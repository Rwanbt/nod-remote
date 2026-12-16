package app.nod

import android.app.job.JobParameters
import android.app.job.JobService

/** Every 15 minutes while the app is closed: replies, questions or failures that arrived meanwhile. */
class ReplyCheckJob : JobService() {
    private var worker: Thread? = null

    override fun onStartJob(params: JobParameters): Boolean {
        val watch = ReplyWatch.load(this) ?: return false
        if (ReplyWatch.appVisible || ReplyWatchService.running) return false
        worker = Thread({
            try {
                watch.check(watch.snapshot())
            } catch (_: Exception) {
            }
            jobFinished(params, false)
        }, "nod-reply-check").also { it.start() }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        worker?.interrupt()
        return true
    }
}
