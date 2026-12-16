package app.nod

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

class ReplyWatchService : Service() {

    companion object {
        private const val CHANNEL_ID = "nod-working"
        private const val NOTIFICATION_ID = 1002
        private const val MAX_WATCH_MS = 30 * 60_000L
        private const val POLL_MS = 4_000L

        @Volatile var running = false

        fun start(context: Context) {
            try {
                context.startForegroundService(Intent(context, ReplyWatchService::class.java))
            } catch (_: RuntimeException) {
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, ReplyWatchService::class.java))
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private val expire = Runnable { stopSelf() }
    @Volatile private var poller: Thread? = null

    private fun startPolling() {
        if (poller?.isAlive == true) return
        val watch = ReplyWatch.load(this) ?: return
        poller = Thread({
            var errors = 0
            var first = true
            while (!Thread.currentThread().isInterrupted) {
                try {
                    val snapshot = watch.snapshot()
                    if (first) watch.remember(snapshot) else watch.check(snapshot)
                    errors = 0
                    if (!snapshot.busy && !first) break
                    first = false
                } catch (_: InterruptedException) {
                    return@Thread
                } catch (_: Exception) {
                    if (++errors >= 30) break
                }
                try {
                    Thread.sleep(POLL_MS)
                } catch (_: InterruptedException) {
                    return@Thread
                }
            }
            handler.post { stopSelf() }
        }, "nod-reply-watch").also { it.start() }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureChannel()
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, BrowserActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_nod)
            .setContentTitle(getString(R.string.working_title))
            .setContentText(getString(R.string.working_body))
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setContentIntent(open)
            .build()
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
        } catch (_: RuntimeException) {
            stopSelf()
            return START_NOT_STICKY
        }
        running = true
        handler.removeCallbacks(expire)
        handler.postDelayed(expire, MAX_WATCH_MS)
        startPolling()
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        poller?.interrupt()
        poller = null
        handler.removeCallbacks(expire)
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    private fun ensureChannel() {
        val manager = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.working_channel),
            NotificationManager.IMPORTANCE_MIN,
        ).apply {
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
        }
        manager.createNotificationChannel(channel)
    }
}
