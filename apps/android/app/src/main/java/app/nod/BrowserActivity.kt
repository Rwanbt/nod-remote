package app.nod

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import app.nod.databinding.ActivityBrowserBinding
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

class BrowserActivity : NodActivity() {

    companion object {
        const val EXTRA_NAME = "app.nod.extra.NAME"
        const val EXTRA_URL = "app.nod.extra.URL"
        private const val STATE_URL = "app.nod.state.URL"
        private const val PAIRING_PATH = "/_nod/pair"
        private const val CHANNEL_ID = "nod-replies"
        private const val NOTIFICATION_ID = 1001
        private const val REPLY_TAG_PREFIX = "nod.browser-notifications.last."
    }

    private lateinit var binding: ActivityBrowserBinding
    private lateinit var store: ServerStore
    private var serverUrl: String = ""
    @Volatile private var mainFrameUrl: String = ""
    @Volatile private var busy = false
    private var requestedRefreshRate = 0f
    private val relaxRefreshRate = Runnable { applyRefreshRate(0f) }
    private val scanner =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val url = result.data?.getStringExtra(ScannerActivity.EXTRA_URL).orEmpty()
            if (result.resultCode != RESULT_OK || url.isEmpty()) return@registerForActivityResult
            val server = Server(ServerUrl.suggestedName(url).ifEmpty { url }, url, System.currentTimeMillis())
            if (!store.add(server)) toast(getString(R.string.server_duplicate))
            switchTo(store.all().firstOrNull { it.url == url }?.url ?: return@registerForActivityResult)
        }
    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            dispatchNotificationPermission(granted)
        }
    private var pendingAudioRequest: PermissionRequest? = null
    private val audioPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val request = pendingAudioRequest
            pendingAudioRequest = null
            if (granted) request?.grant(request.resources) else request?.deny()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityBrowserBinding.inflate(layoutInflater)
        setContentView(binding.root)
        binding.root.applySystemBarPadding(includeIme = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
        setLightSystemBars(!isNightMode())
        store = ServerStore(this)
        serverUrl = savedInstanceState?.getString(STATE_URL) ?: intent.getStringExtra(EXTRA_URL).orEmpty()
        if (serverUrl.isNotEmpty()) store.rememberLast(serverUrl)
        configureWebView()
        ensureNotificationChannel()
        askNotificationsOnce()
        binding.retry.setOnClickListener { reload() }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    binding.errorPanel.visibility == View.VISIBLE -> chooseServer()
                    binding.webView.canGoBack() -> binding.webView.goBack()
                    else -> moveTaskToBack(true)
                }
            }
        })
        val restored = savedInstanceState != null && binding.webView.restoreState(savedInstanceState) != null
        if (!restored) load(serverUrl)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(STATE_URL, serverUrl)
        binding.webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        binding.webView.onResume()
        ReplyWatch.appVisible = true
        ReplyWatchService.stop(this)
        NotificationManagerCompat.from(this).cancelAll()
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        ReplyWatch.appVisible = false
        val notify = ReplyWatch.enabled(this)
        if (notify) {
            ReplyWatch.schedule(this)
            if (busy) {
                ReplyWatchService.start(this)
            } else {
                val watch = ReplyWatch.load(this)
                Thread({
                    try {
                        watch?.remember(watch.snapshot())
                    } catch (_: Exception) {
                    }
                }, "nod-reply-baseline").start()
            }
        }
        super.onPause()
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        val web = binding.webView
        web.removeCallbacks(relaxRefreshRate)
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> applyRefreshRate(fastestRefreshRate())
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> web.postDelayed(relaxRefreshRate, 2_500)
        }
        return super.dispatchTouchEvent(event)
    }

    @Suppress("DEPRECATION")
    private fun fastestRefreshRate(): Float {
        val display = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) display else null)
            ?: windowManager.defaultDisplay
        val now = display.mode
        return display.supportedModes
            .filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }
            .maxOfOrNull { it.refreshRate }
            ?.coerceAtLeast(now.refreshRate) ?: now.refreshRate
    }

    private fun applyRefreshRate(rate: Float) {
        if (rate == requestedRefreshRate) return
        requestedRefreshRate = rate
        window.attributes = window.attributes.apply { preferredRefreshRate = rate }
    }

    private fun chooseServer() {
        startActivity(
            Intent(this, MainActivity::class.java)
                .putExtra(MainActivity.EXTRA_CHOOSE, true)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),
        )
        finish()
    }

    private fun switchTo(url: String) {
        if (url == serverUrl) return
        serverUrl = url
        store.rememberLast(url)
        load(url)
        binding.webView.clearHistory()
    }

    private fun serversJson(): String {
        val origin = serverUrl.toUri()
        val array = JSONArray()
        store.all().forEach { server ->
            val uri = server.url.toUri()
            val current = uri.scheme == origin.scheme && uri.host == origin.host && uri.port == origin.port
            array.put(JSONObject().put("name", server.name).put("url", server.url).put("current", current))
        }
        return array.toString()
    }

    private fun trustedFrame(): Boolean {
        val frame = mainFrameUrl.toUri()
        val origin = serverUrl.toUri()
        return frame.scheme == origin.scheme && frame.host == origin.host && frame.port == origin.port
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val url = intent.getStringExtra(EXTRA_URL)
        if (!url.isNullOrEmpty() && url != serverUrl) {
            serverUrl = url
            load(url)
        }
    }

    override fun onDestroy() {
        val web = binding.webView
        (web.parent as? ViewGroup)?.removeView(web)
        web.stopLoading()
        web.destroy()
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0)
            WebView.setWebContentsDebuggingEnabled(true)
        val web = binding.webView
        web.setBackgroundColor(getColor(R.color.nod_bg))
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            cacheMode = android.webkit.WebSettings.LOAD_DEFAULT
            offscreenPreRaster = true
            mediaPlaybackRequiresUserGesture = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            textZoom = (100 * resources.configuration.fontScale).roundToInt().coerceIn(85, 200)
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(web, true)
        }
        web.addJavascriptInterface(NativeBridge(), "nodNative")
        web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                binding.progress.progress = newProgress
                binding.progress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val audio = request.resources.filter { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }
                if (audio.isEmpty()) {
                    request.deny()
                    return
                }
                if (ContextCompat.checkSelfPermission(this@BrowserActivity, Manifest.permission.RECORD_AUDIO) ==
                    PackageManager.PERMISSION_GRANTED
                ) {
                    request.grant(audio.toTypedArray())
                } else {
                    pendingAudioRequest?.deny()
                    pendingAudioRequest = request
                    audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest?) {
                if (pendingAudioRequest === request) pendingAudioRequest = null
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                mainFrameUrl = url.orEmpty()
                hideError()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                CookieManager.getInstance().flush()
                val current = view?.url ?: return
                if (!current.startsWith("about:")) rememberUrl(current)
            }

            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                if (request?.isForMainFrame != true) return
                showError(error?.description?.toString().orEmpty(), error?.errorCode ?: 0)
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase().orEmpty()
                if (scheme == "http" || scheme == "https") return false
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (error: ActivityNotFoundException) {
                    toast(getString(R.string.browser_scheme_unsupported, scheme))
                    true
                }
            }
        }
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.notification_channel),
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply { description = getString(R.string.notification_channel_description) }
        manager.createNotificationChannel(channel)
    }

    private fun notificationPermission(): String = when {
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ->
            if (NotificationManagerCompat.from(this).areNotificationsEnabled()) "granted" else "denied"
        ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED -> "granted"
        else -> "default"
    }

    private fun askNotificationsOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || notificationPermission() == "granted") return
        val prefs = getSharedPreferences("nod_app", MODE_PRIVATE)
        if (prefs.getBoolean("notifications_asked", false)) return
        prefs.edit().putBoolean("notifications_asked", true).apply()
        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            dispatchNotificationPermission(notificationPermission() == "granted")
        }
    }

    private fun dispatchNotificationPermission(granted: Boolean) {
        val value = if (granted) "true" else "false"
        binding.webView.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('nod:native-permission',{detail:$value}))",
            null,
        )
    }

    private fun postNotification(title: String, body: String, tag: String) {
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) return
        ensureNotificationChannel()
        val intent = Intent(this, BrowserActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP,
            )
            putExtra(EXTRA_URL, serverUrl)
        }
        val pending = PendingIntent.getActivity(
            this,
            tag.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_nod)
            .setContentTitle(title.take(120))
            .setContentText(body.take(200))
            .setStyle(NotificationCompat.BigTextStyle().bigText(body.take(500)))
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()
        try {
            NotificationManagerCompat.from(this).notify(tag, NOTIFICATION_ID, notification)
        } catch (_: SecurityException) {
        }
    }

    private fun cancelNotification(tag: String) {
        NotificationManagerCompat.from(this).cancel(tag, NOTIFICATION_ID)
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun notificationPermission(): String = this@BrowserActivity.notificationPermission()

        @JavascriptInterface
        fun requestNotificationPermission() {
            runOnUiThread { this@BrowserActivity.requestNotificationPermission() }
        }

        @JavascriptInterface
        fun notify(title: String, body: String, tag: String) {
            if (tag.startsWith(REPLY_TAG_PREFIX)) return
            runOnUiThread { postNotification(title, body, tag) }
        }

        @JavascriptInterface
        fun cancel(tag: String) {
            runOnUiThread { cancelNotification(tag) }
        }

        @JavascriptInterface
        fun alerts(value: Boolean) {
            if (trustedFrame()) ReplyWatch.setEnabled(this@BrowserActivity, value)
        }

        @JavascriptInterface
        fun busy(value: Boolean) {
            if (trustedFrame()) this@BrowserActivity.busy = value
        }

        @JavascriptInterface
        fun servers(): String = if (trustedFrame()) serversJson() else "[]"

        @JavascriptInterface
        fun openServer(url: String) {
            if (!trustedFrame()) return
            runOnUiThread { store.all().firstOrNull { it.url == url }?.let { switchTo(it.url) } }
        }

        @JavascriptInterface
        fun addServer() {
            if (!trustedFrame()) return
            runOnUiThread { scanner.launch(Intent(this@BrowserActivity, ScannerActivity::class.java)) }
        }
    }

    private fun load(url: String) {
        if (url.isEmpty()) {
            showError("", 0)
            return
        }
        hideError()
        binding.webView.loadUrl(url)
    }

    private fun reload() {
        hideError()
        val current = binding.webView.url
        if (current.isNullOrEmpty()) load(serverUrl) else binding.webView.reload()
    }

    private fun rememberUrl(current: String) {
        val previous = serverUrl.toUri()
        val next = current.toUri()
        val sameOrigin = previous.scheme == next.scheme &&
            previous.host == next.host &&
            previous.port == next.port
        if (!sameOrigin || !previous.path.orEmpty().endsWith(PAIRING_PATH)) return
        val updated = store.updateUrl(serverUrl, current) ?: return
        mainFrameUrl = current
        serverUrl = updated
    }

    private fun showError(description: String, code: Int) {
        binding.errorMessage.setText(R.string.browser_error_body)
        if (description.isEmpty()) {
            binding.errorDetail.visibility = View.GONE
        } else {
            binding.errorDetail.text = getString(R.string.browser_error_detail, description, code)
            binding.errorDetail.visibility = View.VISIBLE
        }
        binding.errorPanel.visibility = View.VISIBLE
        binding.progress.visibility = View.GONE
        binding.webView.visibility = View.INVISIBLE
    }

    private fun hideError() {
        binding.errorPanel.visibility = View.GONE
        binding.webView.visibility = View.VISIBLE
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }
}
