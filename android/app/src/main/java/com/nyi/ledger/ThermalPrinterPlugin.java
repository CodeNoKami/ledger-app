package com.nyi.ledger;

import android.Manifest;
import android.app.PendingIntent;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.Collection;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "ThermalPrinter",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = { Manifest.permission.BLUETOOTH_CONNECT }
        )
    }
)
public class ThermalPrinterPlugin extends Plugin {
    private static final String TAG = "ThermalPrinterPlugin";
    private static final String USB_PERMISSION_ACTION = "com.nyi.ledger.USB_PRINTER_PERMISSION";
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private BluetoothSocket bluetoothSocket;
    private UsbDeviceConnection usbConnection;
    private UsbInterface usbInterface;
    private UsbEndpoint usbOutEndpoint;
    private UsbDevice connectedUsbDevice;
    private Socket lanSocket;
    private String connectionTransport = "";
    private String connectionName = "";
    private String bluetoothAddress = "";
    private String lanHost = "";
    private int lanPort;
    private PluginCall pendingUsbCall;
    private UsbDevice pendingUsbDevice;
    private boolean usbReceiverRegistered;

    private final BroadcastReceiver usbPermissionReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (!USB_PERMISSION_ACTION.equals(intent.getAction())) return;
            PluginCall call = pendingUsbCall;
            UsbDevice device = pendingUsbDevice;
            pendingUsbCall = null;
            pendingUsbDevice = null;
            if (call == null || device == null) return;

            boolean granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false);
            if (!granted) {
                call.reject("USB permission was denied. Allow access to the connected printer.");
                return;
            }
            openUsbPrinter(call, device);
        }
    };

    @Override
    public void load() {
        ContextCompat.registerReceiver(
            getContext(),
            usbPermissionReceiver,
            new IntentFilter(USB_PERMISSION_ACTION),
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
        usbReceiverRegistered = true;
    }

    @PluginMethod
    public void listBluetoothDevices(PluginCall call) {
        if (requiresBluetoothPermission(call, "bluetoothListPermission")) return;
        listBluetoothDevicesWithPermission(call);
    }

    @PermissionCallback
    private void bluetoothListPermission(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            call.reject("Bluetooth permission denied. Allow Nearby devices access in Android settings.");
            return;
        }
        listBluetoothDevicesWithPermission(call);
    }

    private boolean requiresBluetoothPermission(PluginCall call, String callbackName) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false;
        if (hasBluetoothConnectPermission()) return false;
        requestPermissionForAlias("bluetooth", call, callbackName);
        return true;
    }

    private boolean hasBluetoothConnectPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        return getPermissionState("bluetooth") == PermissionState.GRANTED ||
            ContextCompat.checkSelfPermission(
                getContext(),
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED;
    }

    private BluetoothAdapter getBluetoothAdapter() {
        BluetoothManager manager = (BluetoothManager) getContext()
            .getSystemService(Context.BLUETOOTH_SERVICE);
        return manager == null ? null : manager.getAdapter();
    }

    private void listBluetoothDevicesWithPermission(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            call.reject("Bluetooth permission is not granted. Allow Nearby devices access in Android settings.");
            return;
        }
        try {
            BluetoothAdapter adapter = getBluetoothAdapter();
            if (adapter == null) {
                call.reject("This Android device does not support Bluetooth.");
                return;
            }
            if (!adapter.isEnabled()) {
                call.reject("Bluetooth is off. Turn on Bluetooth and try again.");
                return;
            }

            JSArray devices = new JSArray();
            Collection<BluetoothDevice> bondedDevices = adapter.getBondedDevices();
            for (BluetoothDevice device : bondedDevices) {
                JSObject item = new JSObject();
                item.put("name", device.getName() == null ? "Bluetooth printer" : device.getName());
                item.put("address", device.getAddress());
                item.put("transport", "bluetooth");
                devices.put(item);
            }
            JSObject result = new JSObject();
            result.put("devices", devices);
            call.resolve(result);
        } catch (SecurityException exception) {
            Log.w(TAG, "Could not list paired Bluetooth devices", exception);
            call.reject(bluetoothSecurityError("Could not list paired Bluetooth devices", exception));
        }
    }

    @PluginMethod
    public void connectBluetooth(PluginCall call) {
        if (requiresBluetoothPermission(call, "bluetoothConnectPermission")) return;
        connectBluetoothWithPermission(call);
    }

    @PermissionCallback
    private void bluetoothConnectPermission(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            call.reject("Bluetooth permission denied. Allow Nearby devices access in Android settings.");
            return;
        }
        connectBluetoothWithPermission(call);
    }

    private void connectBluetoothWithPermission(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            call.reject("Bluetooth permission is not granted. Allow Nearby devices access in Android settings.");
            return;
        }
        String address = call.getString("address", "").trim();
        if (address.isEmpty()) {
            call.reject("Select a paired Bluetooth printer first.");
            return;
        }
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("Bluetooth is off. Turn on Bluetooth and try again.");
            return;
        }

        getBridge().saveCall(call);
        ioExecutor.execute(() -> {
            try {
                BluetoothDevice device = adapter.getRemoteDevice(address);
                if (device.getBondState() != BluetoothDevice.BOND_BONDED) {
                    call.reject("Printer is not paired. Pair it in Android Bluetooth settings first.");
                    return;
                }
                if (
                    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
                    ContextCompat.checkSelfPermission(
                        getContext(),
                        Manifest.permission.BLUETOOTH_SCAN
                    ) == PackageManager.PERMISSION_GRANTED
                ) {
                    try {
                        adapter.cancelDiscovery();
                    } catch (SecurityException exception) {
                        Log.w(TAG, "Could not stop Bluetooth discovery before connecting", exception);
                    }
                } else {
                    Log.w(TAG, "Skipping Bluetooth discovery cancellation: BLUETOOTH_SCAN permission is not granted");
                }
                disconnectCurrentPrinter();
                BluetoothSocket socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                socket.connect();
                synchronized (this) {
                    bluetoothSocket = socket;
                    connectionTransport = "bluetooth";
                    String requestedName = call.getString("name");
                    String deviceName = device.getName();
                    connectionName = requestedName != null && !requestedName.trim().isEmpty()
                        ? requestedName.trim()
                        : deviceName != null && !deviceName.trim().isEmpty()
                            ? deviceName.trim()
                            : "Bluetooth printer";
                    bluetoothAddress = address;
                }
                call.resolve(buildStatus());
            } catch (SecurityException exception) {
                Log.w(TAG, "Could not connect to paired Bluetooth printer", exception);
                call.reject(bluetoothSecurityError(
                    "Could not connect to paired Bluetooth printer",
                    exception
                ));
            } catch (IOException | IllegalArgumentException exception) {
                call.reject("Could not connect to the paired Bluetooth printer. Make sure it is on and nearby.");
            }
        });
    }

    private String bluetoothSecurityError(String operation, SecurityException exception) {
        String detail = exception.getMessage();
        return operation + " because Android blocked Bluetooth access: " +
            (detail == null ? exception.getClass().getSimpleName() : detail);
    }

    @PluginMethod
    public void listUsbDevices(PluginCall call) {
        UsbManager manager = getUsbManager();
        JSArray devices = new JSArray();
        for (UsbDevice device : manager.getDeviceList().values()) {
            JSObject item = new JSObject();
            item.put("name", getUsbDeviceName(device));
            item.put("deviceName", device.getDeviceName());
            item.put("vendorId", device.getVendorId());
            item.put("productId", device.getProductId());
            item.put("transport", "usb");
            devices.put(item);
        }
        JSObject result = new JSObject();
        result.put("devices", devices);
        call.resolve(result);
    }

    @PluginMethod
    public void connectUsb(PluginCall call) {
        UsbDevice device = findUsbDevice(
            call.getInt("vendorId", -1),
            call.getInt("productId", -1),
            call.getString("name", "")
        );
        if (device == null) {
            call.reject("USB printer is unplugged. Connect it with an OTG adapter and try again.");
            return;
        }

        UsbManager manager = getUsbManager();
        if (manager.hasPermission(device)) {
            openUsbPrinter(call, device);
            return;
        }
        if (pendingUsbCall != null) {
            call.reject("A USB printer permission request is already in progress.");
            return;
        }

        pendingUsbCall = call;
        pendingUsbDevice = device;
        getBridge().saveCall(call);
        Intent permissionIntent = new Intent(USB_PERMISSION_ACTION);
        permissionIntent.setPackage(getContext().getPackageName());
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
            getContext(),
            0,
            permissionIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        manager.requestPermission(device, pendingIntent);
    }

    private void openUsbPrinter(PluginCall call, UsbDevice device) {
        ioExecutor.execute(() -> {
            UsbManager manager = getUsbManager();
            UsbDeviceConnection connection = manager.openDevice(device);
            if (connection == null) {
                call.reject("Could not open the USB printer. Check the OTG connection and USB permission.");
                return;
            }
            UsbInterface selectedInterface = null;
            UsbEndpoint outputEndpoint = null;
            for (int interfaceIndex = 0; interfaceIndex < device.getInterfaceCount(); interfaceIndex++) {
                UsbInterface candidate = device.getInterface(interfaceIndex);
                for (int endpointIndex = 0; endpointIndex < candidate.getEndpointCount(); endpointIndex++) {
                    UsbEndpoint endpoint = candidate.getEndpoint(endpointIndex);
                    if (
                        endpoint.getType() == UsbConstants.USB_ENDPOINT_XFER_BULK &&
                        endpoint.getDirection() == UsbConstants.USB_DIR_OUT
                    ) {
                        selectedInterface = candidate;
                        outputEndpoint = endpoint;
                        break;
                    }
                }
                if (outputEndpoint != null) break;
            }

            if (selectedInterface == null || outputEndpoint == null) {
                connection.close();
                call.reject("The connected USB device does not expose a compatible ESC/POS output interface.");
                return;
            }
            if (!connection.claimInterface(selectedInterface, true)) {
                connection.close();
                call.reject("Could not claim the USB printer interface. Disconnect other apps using the printer.");
                return;
            }

            disconnectCurrentPrinter();
            synchronized (this) {
                usbConnection = connection;
                usbInterface = selectedInterface;
                usbOutEndpoint = outputEndpoint;
                connectedUsbDevice = device;
                connectionTransport = "usb";
                connectionName = getUsbDeviceName(device);
            }
            call.resolve(buildStatus());
        });
    }

    @PluginMethod
    public void connectLan(PluginCall call) {
        String host = call.getString("host", "").trim();
        int port = call.getInt("port", 9100);
        if (host.isEmpty() || port < 1 || port > 65535) {
            call.reject("Enter a valid LAN printer address and port.");
            return;
        }

        getBridge().saveCall(call);
        ioExecutor.execute(() -> {
            Socket socket = new Socket();
            try {
                socket.connect(new InetSocketAddress(host, port), 5000);
                disconnectCurrentPrinter();
                synchronized (this) {
                    lanSocket = socket;
                    connectionTransport = "lan";
                    connectionName = "LAN thermal printer";
                    lanHost = host;
                    lanPort = port;
                }
                call.resolve(buildStatus());
            } catch (IOException exception) {
                try {
                    socket.close();
                } catch (IOException ignored) {
                    // Closing a failed connection has no additional recovery action.
                }
                call.reject("Could not reach the LAN printer. Check its address, port, and network connection.");
            }
        });
    }

    @PluginMethod
    public void send(PluginCall call) {
        String encodedData = call.getString("data", "");
        byte[] data;
        try {
            data = Base64.decode(encodedData, Base64.DEFAULT);
        } catch (IllegalArgumentException exception) {
            call.reject("Receipt data could not be encoded for the printer.");
            return;
        }

        getBridge().saveCall(call);
        ioExecutor.execute(() -> {
            try {
                sendBytes(data);
                call.resolve();
            } catch (IOException | SecurityException exception) {
                disconnectCurrentPrinter();
                call.reject("Printer disconnected while sending the receipt. Reconnect and try again.");
            }
        });
    }

    private void sendBytes(byte[] data) throws IOException {
        synchronized (this) {
            if ("bluetooth".equals(connectionTransport) && bluetoothSocket != null && bluetoothSocket.isConnected()) {
                OutputStream output = bluetoothSocket.getOutputStream();
                output.write(data);
                output.flush();
                return;
            }
            if ("usb".equals(connectionTransport) && usbConnection != null && connectedUsbDevice != null) {
                boolean stillConnected = getUsbManager().getDeviceList().containsKey(connectedUsbDevice.getDeviceName());
                if (!stillConnected) throw new IOException("USB printer unplugged");
                final int maxTransferBytes = 16 * 1024;
                int offset = 0;
                while (offset < data.length) {
                    int requested = Math.min(maxTransferBytes, data.length - offset);
                    int sent = usbConnection.bulkTransfer(
                        usbOutEndpoint,
                        data,
                        offset,
                        requested,
                        5000
                    );
                    if (sent <= 0 || sent > requested) {
                        throw new IOException("USB transfer incomplete");
                    }
                    offset += sent;
                }
                return;
            }
            if ("lan".equals(connectionTransport) && lanSocket != null && lanSocket.isConnected() && !lanSocket.isClosed()) {
                OutputStream output = lanSocket.getOutputStream();
                output.write(data);
                output.flush();
                return;
            }
            throw new IOException("No printer is connected");
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatus());
    }

    private synchronized JSObject buildStatus() {
        boolean connected = false;
        if ("bluetooth".equals(connectionTransport)) {
            try {
                BluetoothAdapter adapter = getBluetoothAdapter();
                connected = bluetoothSocket != null &&
                    bluetoothSocket.isConnected() &&
                    adapter != null &&
                    adapter.isEnabled();
            } catch (SecurityException exception) {
                connected = false;
            }
        } else if ("usb".equals(connectionTransport)) {
            connected = usbConnection != null && connectedUsbDevice != null &&
                getUsbManager().getDeviceList().containsKey(connectedUsbDevice.getDeviceName());
        } else if ("lan".equals(connectionTransport)) {
            connected = lanSocket != null && lanSocket.isConnected() && !lanSocket.isClosed();
        }

        JSObject printer = new JSObject();
        printer.put("transport", connectionTransport);
        printer.put("name", connectionName);
        if ("bluetooth".equals(connectionTransport)) printer.put("address", bluetoothAddress);
        if ("usb".equals(connectionTransport) && connectedUsbDevice != null) {
            printer.put("vendorId", connectedUsbDevice.getVendorId());
            printer.put("productId", connectedUsbDevice.getProductId());
        }
        if ("lan".equals(connectionTransport)) {
            printer.put("host", lanHost);
            printer.put("port", lanPort);
        }

        JSObject status = new JSObject();
        status.put("connected", connected);
        status.put("transport", connectionTransport);
        status.put("printer", printer);
        return status;
    }

    @PluginMethod
    public synchronized void disconnect(PluginCall call) {
        disconnectCurrentPrinter();
        call.resolve(buildStatus());
    }

    private synchronized void disconnectCurrentPrinter() {
        if (bluetoothSocket != null) {
            try {
                bluetoothSocket.close();
            } catch (IOException ignored) {}
            bluetoothSocket = null;
        }
        if (usbConnection != null) {
            UsbDeviceConnection connection = usbConnection;
            UsbInterface claimedInterface = usbInterface;
            usbConnection = null;
            usbInterface = null;
            usbOutEndpoint = null;
            connectedUsbDevice = null;
            try {
                if (claimedInterface != null) connection.releaseInterface(claimedInterface);
            } catch (RuntimeException ignored) {
                // Continue cleanup if the device was already detached or released.
            }
            try {
                connection.close();
            } catch (RuntimeException ignored) {
                // Continue clearing connection state if Android already closed the device.
            }
        }
        if (lanSocket != null) {
            try {
                lanSocket.close();
            } catch (IOException ignored) {}
            lanSocket = null;
        }
        connectionTransport = "";
        connectionName = "";
        bluetoothAddress = "";
        lanHost = "";
        lanPort = 0;
    }

    private UsbManager getUsbManager() {
        return (UsbManager) getContext().getSystemService(Context.USB_SERVICE);
    }

    private UsbDevice findUsbDevice(int vendorId, int productId, String name) {
        for (UsbDevice device : getUsbManager().getDeviceList().values()) {
            if (device.getVendorId() != vendorId || device.getProductId() != productId) continue;
            String deviceName = getUsbDeviceName(device);
            if (name == null || name.trim().isEmpty() || name.equals(deviceName)) return device;
        }
        return null;
    }

    private String getUsbDeviceName(UsbDevice device) {
        String productName = device.getProductName();
        if (productName != null && !productName.trim().isEmpty()) return productName;
        String manufacturer = device.getManufacturerName();
        return manufacturer == null || manufacturer.trim().isEmpty()
            ? "USB thermal printer"
            : manufacturer + " printer";
    }

    @Override
    protected void handleOnDestroy() {
        disconnectCurrentPrinter();
        ioExecutor.shutdownNow();
        if (usbReceiverRegistered) {
            getContext().unregisterReceiver(usbPermissionReceiver);
            usbReceiverRegistered = false;
        }
        super.handleOnDestroy();
    }
}
