package com.nyi.ledger;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

public class LedgerSummaryWidget extends AppWidgetProvider {
    private static final String ACTION_REFRESH = "com.nyi.ledger.WIDGET_REFRESH";
    private static final String SUMMARY_KEY = "ledger_widget_summary";

    @Override
    public void onUpdate(
        Context context,
        AppWidgetManager manager,
        int[] appWidgetIds
    ) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, manager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (!ACTION_REFRESH.equals(intent.getAction())) return;

        updateAll(context);
        Intent launch = new Intent(context, MainActivity.class);
        launch.setAction(Intent.ACTION_VIEW);
        launch.setData(Uri.parse("com.nyi.ledger://widget/refresh"));
        launch.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        context.startActivity(launch);
    }

    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(
            new ComponentName(context, LedgerSummaryWidget.class)
        );
        for (int id : ids) updateWidget(context, manager, id);
    }

    private static void updateWidget(
        Context context,
        AppWidgetManager manager,
        int appWidgetId
    ) {
        Bundle options = manager.getAppWidgetOptions(appWidgetId);
        int minWidth = options.getInt(
            AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,
            0
        );
        int layout = minWidth >= 220
            ? R.layout.widget_ledger_summary_wide
            : R.layout.widget_ledger_summary;
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);

        String summary = context
            .getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
            .getString(SUMMARY_KEY, "{}");
        try {
            JSONObject data = new JSONObject(summary);
            boolean lightTheme = "light".equals(data.optString("theme", "dark"));
            int backgroundColor = lightTheme ? 0xFFF5F2EB : 0xFF25282C;
            int textColor = lightTheme ? 0xFF25282C : 0xFFF5F2EB;
            views.setInt(R.id.widget_root, "setBackgroundColor", backgroundColor);
            views.setTextColor(R.id.widget_net_2d, textColor);
            views.setTextColor(R.id.widget_net_3d, textColor);
            views.setTextColor(R.id.widget_unpaid, textColor);
            views.setInt(
                R.id.widget_refresh,
                "setColorFilter",
                accentColor(data.optString("accent", "blue"))
            );
            views.setTextViewText(
                R.id.widget_net_2d,
                "2D  " + formatNumber(data.optDouble("todayNet2d", 0))
            );
            views.setTextViewText(
                R.id.widget_net_3d,
                "3D  " + formatNumber(data.optDouble("todayNet3d", 0))
            );
            views.setTextViewText(
                R.id.widget_unpaid,
                "Unpaid  " + formatNumber(data.optDouble("unpaidTotal", 0))
            );
            views.setTextViewText(
                R.id.widget_updated,
                data.optString("updatedAt", "Open Ledger to refresh")
            );
        } catch (JSONException error) {
            views.setTextViewText(R.id.widget_net_2d, "2D  —");
            views.setTextViewText(R.id.widget_net_3d, "3D  —");
            views.setTextViewText(R.id.widget_unpaid, "Unpaid  —");
            views.setTextViewText(R.id.widget_updated, "Open Ledger to refresh");
        }

        Intent refresh = new Intent(context, LedgerSummaryWidget.class);
        refresh.setAction(ACTION_REFRESH);
        refresh.setData(Uri.parse("ledger-widget://refresh/" + appWidgetId));
        PendingIntent refreshPendingIntent = PendingIntent.getBroadcast(
            context,
            appWidgetId,
            refresh,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_refresh, refreshPendingIntent);

        Intent openEntry = new Intent(context, MainActivity.class);
        openEntry.setAction(Intent.ACTION_VIEW);
        openEntry.setData(Uri.parse("com.nyi.ledger://entry/new"));
        openEntry.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        PendingIntent openPendingIntent = PendingIntent.getActivity(
            context,
            appWidgetId + 10000,
            openEntry,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, openPendingIntent);
        manager.updateAppWidget(appWidgetId, views);
    }

    private static String formatNumber(double value) {
        return NumberFormat.getNumberInstance(Locale.getDefault()).format(value);
    }

    private static int accentColor(String accent) {
        switch (accent) {
            case "green":
                return 0xFF43C468;
            case "orange":
                return 0xFFF39C38;
            case "purple":
                return 0xFFB57CF6;
            case "pink":
                return 0xFFF06284;
            case "indigo":
                return 0xFF7C7CF8;
            case "fuchsia":
                return 0xFFD966E3;
            case "white":
                return 0xFFFFFFFF;
            case "black":
                return 0xFF141619;
            default:
                return 0xFF4F9CF9;
        }
    }
}
