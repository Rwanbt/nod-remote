package app.nod

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.webkit.CookieManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.edit
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Reads Nod's state natively, so replies are notified even when the WebView is asleep or gone. */
class ReplyWatch private constructor(private val context: Context, val server: String) {

    data class Snapshot(
        val busy: Boolean,
        val assistantId: String?,
        val assistantAt: String,
        val assistantText: String,
        val failed: Set<String>,
        val waiting: Set<String>,
    )

    companion object {
        const val ALERT_CHANNEL = "nod-alerts"
        private const val ALERT_ID = 1003
        private const val JOB_ID = 1224
        private const val PREFS = "nod_reply_watch"
        private const val KEY_ENABLED = "enabled"
        private const val KEY_ASSISTANT = "assistant"
        private const val KEY_AT = "assistantAt"
        private const val KEY_FAILED = "failed"
        private const val KEY_WAITING = "waiting"
        private const val KEY_SERVER = "server"

        @Volatile var appVisible = false

        fun load(context: Context): ReplyWatch? {
            val server = ServerStore(context).lastUrl() ?: return null
            return ReplyWatch(context.applicationContext, server)
        }

        private fun prefs(context: Context) =
            context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        fun setEnabled(context: Context, value: Boolean) =
            prefs(context).edit { putBoolean(KEY_ENABLED, value) }

        fun enabled(context: Context) =
            prefs(context).getBoolean(KEY_ENABLED, true) &&
                NotificationManagerCompat.from(context).areNotificationsEnabled()

        fun ensureChannel(context: Context) {
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(
                NotificationChannel(
                    ALERT_CHANNEL,
                    context.getString(R.string.alert_channel),
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply { description = context.getString(R.string.alert_channel_description) },
            )
        }

        fun schedule(context: Context) {
            val job = JobInfo.Builder(JOB_ID, ComponentName(context, ReplyCheckJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60_000L)
                .build()
            try {
                context.getSystemService(JobScheduler::class.java).schedule(job)
            } catch (_: RuntimeException) {
            }
        }

        fun cancelAlerts(context: Context) = NotificationManagerCompat.from(context).cancel(ALERT_ID)
    }

    private val prefs = prefs(context)

    private fun fetch(path: String): JSONObject {
        val connection = URL(server.trimEnd('/') + path).openConnection() as HttpURLConnection
        connection.connectTimeout = 10_000
        connection.readTimeout = 15_000
        connection.instanceFollowRedirects = false
        connection.setRequestProperty("Accept", "application/json")
        CookieManager.getInstance().getCookie(server)?.let { connection.setRequestProperty("Cookie", it) }
        try {
            if (connection.responseCode != 200) error("HTTP ${connection.responseCode}")
            val text = connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
            return JSONObject(text)
        } finally {
            connection.disconnect()
        }
    }

    fun snapshot(): Snapshot {
        val state = fetch("/api/state")
        val turns = state.optJSONArray("turns") ?: JSONArray()
        var busy = false
        val failed = HashSet<String>()
        for (i in 0 until turns.length()) {
            val turn = turns.optJSONObject(i) ?: continue
            when (turn.optString("status")) {
                "queued", "running" -> busy = true
                "failed" -> failed += turn.optString("id")
            }
        }
        val messages = state.optJSONArray("messages") ?: JSONArray()
        var last: JSONObject? = null
        for (i in 0 until messages.length()) {
            val message = messages.optJSONObject(i) ?: continue
            if (message.optString("role") != "assistant") continue
            if (last == null || message.optString("createdAt") >= last.optString("createdAt")) last = message
        }
        val waiting = HashSet<String>()
        state.optJSONArray("pendingAnswerChoiceMessageIds")?.let { ids ->
            for (i in 0 until ids.length()) waiting += "choice:" + ids.optString(i)
        }
        state.optJSONArray("verificationRequests")?.let { requests ->
            for (i in 0 until requests.length()) {
                requests.optJSONObject(i)?.optString("id")?.let { waiting += "verify:$it" }
            }
        }
        val text = last?.optString("displayText").orEmpty().ifEmpty { last?.optString("text").orEmpty() }
        return Snapshot(busy, last?.optString("id"), last?.optString("createdAt").orEmpty(), text, failed, waiting)
    }

    /** Stores the current state as already seen, without notifying. */
    fun remember(snapshot: Snapshot) = prefs.edit {
        putString(KEY_SERVER, server)
        putString(KEY_ASSISTANT, snapshot.assistantId)
        putString(KEY_AT, snapshot.assistantAt)
        putStringSet(KEY_FAILED, snapshot.failed)
        putStringSet(KEY_WAITING, snapshot.waiting)
    }

    /** Notifies what changed since the last remembered snapshot, then remembers this one. */
    fun check(snapshot: Snapshot) {
        if (prefs.getString(KEY_SERVER, null) != server) {
            remember(snapshot)
            return
        }
        val seenAt = prefs.getString(KEY_AT, "").orEmpty()
        val seenId = prefs.getString(KEY_ASSISTANT, null)
        val newFailed = snapshot.failed - prefs.getStringSet(KEY_FAILED, emptySet()).orEmpty()
        val newWaiting = snapshot.waiting - prefs.getStringSet(KEY_WAITING, emptySet()).orEmpty()
        val reply = snapshot.assistantId != null && snapshot.assistantId != seenId && snapshot.assistantAt > seenAt
        remember(snapshot)
        if (appVisible || !enabled(context)) return
        when {
            newWaiting.isNotEmpty() -> post(
                context.getString(R.string.alert_waiting_title),
                snapshot.assistantText.ifBlank { context.getString(R.string.alert_waiting_body) },
            )
            reply && !snapshot.busy -> post(
                context.getString(R.string.alert_reply_title),
                snapshot.assistantText.ifBlank { context.getString(R.string.alert_reply_body) },
            )
            newFailed.isNotEmpty() -> post(
                context.getString(R.string.alert_failed_title),
                context.getString(R.string.alert_failed_body),
            )
        }
    }

    private fun post(title: String, body: String) {
        ensureChannel(context)
        val open = PendingIntent.getActivity(
            context,
            ALERT_ID,
            Intent(context, BrowserActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(BrowserActivity.EXTRA_URL, server),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val clean = body.replace(Regex("[*_`#>]+"), "").replace(Regex("\\s+"), " ").trim()
        val notification = NotificationCompat.Builder(context, ALERT_CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_nod)
            .setContentTitle(title)
            .setContentText(clean.take(200))
            .setStyle(NotificationCompat.BigTextStyle().bigText(clean.take(800)))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        try {
            NotificationManagerCompat.from(context).notify(ALERT_ID, notification)
        } catch (_: SecurityException) {
        }
    }
}
