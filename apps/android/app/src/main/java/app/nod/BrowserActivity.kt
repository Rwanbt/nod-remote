package app.nod

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import app.nod.databinding.ActivityBrowserBinding
import kotlin.math.roundToInt

class BrowserActivity : NodActivity() {

    companion object {
        const val EXTRA_NAME = "app.nod.extra.NAME"
        const val EXTRA_URL = "app.nod.extra.URL"
        private const val STATE_URL = "app.nod.state.URL"
        private const val PAIRING_PATH = "/_nod/pair"
    }

    private lateinit var binding: ActivityBrowserBinding
    private lateinit var store: ServerStore
    private var serverUrl: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityBrowserBinding.inflate(layoutInflater)
        setContentView(binding.root)
        binding.root.applySystemBarPadding(includeIme = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R)
        setLightSystemBars(!isNightMode())
        store = ServerStore(this)
        serverUrl = savedInstanceState?.getString(STATE_URL) ?: intent.getStringExtra(EXTRA_URL).orEmpty()
        configureWebView()
        binding.refresh.setColorSchemeColors(ContextCompat.getColor(this, R.color.nod_accent))
        binding.refresh.setProgressBackgroundColorSchemeColor(ContextCompat.getColor(this, R.color.nod_surface))
        binding.refresh.setOnRefreshListener { refresh() }
        binding.retry.setOnClickListener { reload() }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (binding.webView.canGoBack()) binding.webView.goBack() else finish()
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
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        binding.webView.onPause()
        super.onPause()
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
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            textZoom = (100 * resources.configuration.fontScale).roundToInt().coerceIn(85, 200)
        }
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(web, true)
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                binding.progress.progress = newProgress
                binding.progress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                hideError()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                binding.refresh.isRefreshing = false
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

    private fun load(url: String) {
        if (url.isEmpty()) {
            showError("", 0)
            return
        }
        hideError()
        binding.webView.loadUrl(url)
    }

    private fun refresh() {
        hideError()
        val current = binding.webView.url
        if (current.isNullOrEmpty()) {
            load(serverUrl)
            return
        }
        binding.webView.evaluateJavascript(
            "(function(){if(!document.querySelector('.app-shell'))return false;" +
                "window.dispatchEvent(new Event('nod:refresh'));return true})()",
        ) { result ->
            if (result == "true") {
                binding.refresh.postDelayed({ binding.refresh.isRefreshing = false }, 400)
            } else {
                reload()
            }
        }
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
        serverUrl = updated
    }

    private fun showError(description: String, code: Int) {
        binding.refresh.isRefreshing = false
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
