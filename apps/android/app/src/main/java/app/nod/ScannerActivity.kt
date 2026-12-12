package app.nod

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.core.view.isVisible
import app.nod.databinding.ActivityScannerBinding
import app.nod.databinding.DialogManualUrlBinding
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.zxing.ResultPoint
import com.journeyapps.barcodescanner.BarcodeCallback
import com.journeyapps.barcodescanner.BarcodeResult

class ScannerActivity : NodActivity() {

    companion object {
        const val EXTRA_URL = "app.nod.extra.URL"
        private const val REJECT_COOLDOWN_MS = 1500L
    }

    private lateinit var binding: ActivityScannerBinding
    private var scanning = false
    private var permissionRequested = false
    private var finishing = false
    private var rejectUntil = 0L

    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            hidePermissionPanel()
        } else {
            permissionRequested = true
            showPermissionPanel()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setLightSystemBars(false)
        binding = ActivityScannerBinding.inflate(layoutInflater)
        setContentView(binding.root)
        binding.root.applySystemBarPadding()
        binding.barcodeView.setStatusText("")
        binding.close.setOnClickListener { finish() }
        binding.manual.setOnClickListener { showManualDialog() }
        if (hasCamera()) startScanning() else showPermissionPanel()
    }

    override fun onResume() {
        super.onResume()
        if (!hasCamera()) return
        if (binding.permissionPanel.isVisible) hidePermissionPanel() else startScanning()
    }

    override fun onPause() {
        binding.barcodeView.pauseAndWait()
        scanning = false
        super.onPause()
    }

    private fun hasCamera(): Boolean =
        checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun startScanning() {
        if (scanning || !hasCamera()) return
        scanning = true
        binding.barcodeView.resume()
        binding.barcodeView.decodeContinuous(object : BarcodeCallback {
            override fun barcodeResult(result: BarcodeResult) {
                onScanned(result.text)
            }

            override fun possibleResultPoints(resultPoints: MutableList<ResultPoint>) = Unit
        })
    }

    private fun onScanned(text: String) {
        val now = SystemClock.elapsedRealtime()
        if (now < rejectUntil) return
        when (val checked = ServerUrl.check(text)) {
            is ServerUrl.Result.Invalid -> {
                rejectUntil = now + REJECT_COOLDOWN_MS
                binding.scanError.text = getString(checked.problem.message)
                binding.scanError.visibility = View.VISIBLE
            }

            is ServerUrl.Result.Valid -> finishWith(checked.url)
        }
    }

    private fun finishWith(url: String) {
        finishing = true
        setResult(RESULT_OK, Intent().putExtra(EXTRA_URL, url))
        finish()
    }

    private fun showManualDialog() {
        scanning = false
        binding.barcodeView.pause()
        val view = DialogManualUrlBinding.inflate(layoutInflater)
        view.error.visibility = View.GONE
        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.dialog_manual_title)
            .setMessage(R.string.dialog_manual_message)
            .setView(view.root)
            .setNegativeButton(R.string.action_cancel, null)
            .setPositiveButton(R.string.action_continue, null)
            .create()
        dialog.setOnShowListener {
            view.url.requestFocus()
            dialog.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE)
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                when (val checked = ServerUrl.check(view.url.text.toString())) {
                    is ServerUrl.Result.Invalid -> {
                        view.error.text = getString(checked.problem.message)
                        view.error.visibility = View.VISIBLE
                    }

                    is ServerUrl.Result.Valid -> {
                        finishWith(checked.url)
                        dialog.dismiss()
                    }
                }
            }
        }
        dialog.setOnDismissListener {
            if (!finishing && hasCamera()) startScanning()
        }
        dialog.show()
    }

    private fun showPermissionPanel() {
        scanning = false
        binding.barcodeView.pause()
        binding.permissionPanel.visibility = View.VISIBLE
        val blocked = permissionRequested && !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)
        if (blocked) {
            binding.permissionTitle.setText(R.string.scanner_permission_title_blocked)
            binding.permissionMessage.setText(R.string.scanner_permission_body_blocked)
            binding.permissionAction.setText(R.string.scanner_permission_settings)
            binding.permissionAction.setOnClickListener { openSettings() }
        } else {
            binding.permissionTitle.setText(R.string.scanner_permission_title)
            binding.permissionMessage.setText(R.string.scanner_permission_body)
            binding.permissionAction.setText(R.string.scanner_permission_grant)
            binding.permissionAction.setOnClickListener { requestCamera() }
        }
    }

    private fun hidePermissionPanel() {
        binding.permissionPanel.visibility = View.GONE
        binding.scanError.visibility = View.GONE
        startScanning()
    }

    private fun requestCamera() {
        permissionRequested = true
        cameraPermission.launch(Manifest.permission.CAMERA)
    }

    private fun openSettings() {
        startActivity(
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)),
        )
    }
}
