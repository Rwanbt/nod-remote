package app.nod

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import app.nod.databinding.ActivityServersBinding
import app.nod.databinding.DialogServerBinding
import app.nod.databinding.ItemServerBinding
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import java.text.DateFormat
import java.util.Date

class MainActivity : NodActivity() {

    companion object {
        const val EXTRA_CHOOSE = "app.nod.extra.CHOOSE"
    }

    private lateinit var binding: ActivityServersBinding
    private lateinit var store: ServerStore
    private val dateFormat: DateFormat = DateFormat.getDateInstance(DateFormat.MEDIUM)

    private val scanner = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode != RESULT_OK) return@registerForActivityResult
        val url = result.data?.getStringExtra(ScannerActivity.EXTRA_URL).orEmpty()
        if (url.isEmpty()) return@registerForActivityResult
        showAddDialog(url)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = ServerStore(this)
        val last = store.lastUrl()
        if (savedInstanceState == null && last != null && !intent.getBooleanExtra(EXTRA_CHOOSE, false)) {
            store.all().firstOrNull { it.url == last }?.let { server ->
                open(server)
                finish()
                return
            }
        }
        binding = ActivityServersBinding.inflate(layoutInflater)
        setContentView(binding.root)
        binding.root.applySystemBarPadding()
        setLightSystemBars(!isNightMode())
        binding.addServer.setOnClickListener {
            scanner.launch(Intent(this, ScannerActivity::class.java))
        }
    }

    override fun onResume() {
        super.onResume()
        render()
    }

    private fun render() {
        val servers = store.all()
        binding.serverList.removeAllViews()
        binding.emptyState.visibility = if (servers.isEmpty()) View.VISIBLE else View.GONE
        binding.listHint.visibility = if (servers.isEmpty()) View.GONE else View.VISIBLE
        servers.forEach { server ->
            val item = ItemServerBinding.inflate(layoutInflater, binding.serverList, false)
            item.name.text = server.name
            item.url.text = server.url
            item.added.text = getString(R.string.server_added_on, dateFormat.format(Date(server.addedAt)))
            item.root.setOnClickListener { open(server) }
            item.root.setOnLongClickListener {
                confirmRemove(server)
                true
            }
            binding.serverList.addView(item.root)
        }
    }

    private fun open(server: Server) {
        startActivity(
            Intent(this, BrowserActivity::class.java)
                .putExtra(BrowserActivity.EXTRA_NAME, server.name)
                .putExtra(BrowserActivity.EXTRA_URL, server.url),
        )
    }

    private fun confirmRemove(server: Server) {
        MaterialAlertDialogBuilder(this)
            .setTitle(getString(R.string.delete_title, server.name))
            .setMessage(R.string.delete_body)
            .setNegativeButton(R.string.action_cancel, null)
            .setPositiveButton(R.string.action_delete) { _, _ ->
                store.remove(server.url)
                render()
                toast(getString(R.string.server_deleted, server.name))
            }
            .show()
    }

    private fun showAddDialog(url: String) {
        val view = DialogServerBinding.inflate(layoutInflater)
        view.url.setText(url)
        view.url.setSelection(view.url.text.length)
        view.name.setText(ServerUrl.suggestedName(url))
        view.error.visibility = View.GONE
        val dialog = MaterialAlertDialogBuilder(this)
            .setTitle(R.string.dialog_add_title)
            .setView(view.root)
            .setNegativeButton(R.string.action_cancel, null)
            .setPositiveButton(R.string.action_add, null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                confirmAdd(dialog, view)
            }
        }
        dialog.show()
    }

    private fun confirmAdd(dialog: AlertDialog, view: DialogServerBinding) {
        when (val checked = ServerUrl.check(view.url.text.toString())) {
            is ServerUrl.Result.Invalid -> {
                showError(view, getString(checked.problem.message))
                return
            }

            is ServerUrl.Result.Valid -> {
                val name = view.name.text.toString().trim().ifEmpty { ServerUrl.suggestedName(checked.url) }
                if (name.isEmpty()) {
                    showError(view, getString(R.string.server_name_empty))
                    return
                }
                if (!store.add(Server(name, checked.url, System.currentTimeMillis()))) {
                    showError(view, getString(R.string.server_duplicate))
                    return
                }
                dialog.dismiss()
                render()
                toast(getString(R.string.server_added, name))
            }
        }
    }

    private fun showError(view: DialogServerBinding, message: String) {
        view.error.text = message
        view.error.visibility = View.VISIBLE
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }
}
