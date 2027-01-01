package com.nyi.ledger;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "LedgerWidget")
public class LedgerWidgetPlugin extends Plugin {
    @PluginMethod
    public void updateSummary(PluginCall call) {
        String summary = call.getString("summary");
        if (summary == null) {
            call.reject("A widget summary is required");
            return;
        }

        try {
            new JSONObject(summary);
        } catch (JSONException error) {
            call.reject("The widget summary is invalid JSON", error);
            return;
        }

        Context context = getContext();
        SharedPreferences preferences = context.getSharedPreferences(
            "CapacitorStorage",
            Context.MODE_PRIVATE
        );
        preferences.edit().putString("ledger_widget_summary", summary).apply();

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] widgetIds = manager.getAppWidgetIds(
            new android.content.ComponentName(context, LedgerSummaryWidget.class)
        );
        if (widgetIds.length > 0) {
            Intent update = new Intent(context, LedgerSummaryWidget.class);
            update.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            update.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, widgetIds);
            context.sendBroadcast(update);
        }
        call.resolve();
    }
}
