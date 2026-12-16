package app.nod

import android.content.Context
import androidx.core.content.edit
import androidx.core.net.toUri
import org.json.JSONArray
import org.json.JSONException

class ServerStore(context: Context) {

    private val preferences =
        context.applicationContext.getSharedPreferences(FILE_NAME, Context.MODE_PRIVATE)

    fun all(): List<Server> {
        val raw = preferences.getString(KEY_SERVERS, null) ?: return emptyList()
        val array = try {
            JSONArray(raw)
        } catch (error: JSONException) {
            return emptyList()
        }
        val items = ArrayList<Server>(array.length())
        for (index in 0 until array.length()) {
            val entry = array.optJSONObject(index) ?: continue
            Server.fromJson(entry)?.let(items::add)
        }
        return items.sortedByDescending { it.addedAt }
    }

    fun add(server: Server): Boolean {
        val items = all()
        if (items.any { it.url.sharesOriginWith(server.url) }) return false
        save(items + server)
        return true
    }

    fun remove(url: String) {
        save(all().filterNot { it.url == url })
        if (lastUrl() == url) preferences.edit { remove(KEY_LAST) }
    }

    fun lastUrl(): String? {
        val servers = all()
        val url = preferences.getString(KEY_LAST, null)
            ?: return servers.singleOrNull()?.url
        return url.takeIf { last -> servers.any { it.url == last } }
    }

    fun rememberLast(url: String) {
        preferences.edit { putString(KEY_LAST, url) }
    }

    fun updateUrl(previous: String, current: String): String? {
        if (previous == current) return null
        val items = all()
        if (items.none { it.url == previous }) return null
        if (items.any { it.url == current }) return null
        save(items.map { if (it.url == previous) it.copy(url = current) else it })
        if (preferences.getString(KEY_LAST, null) == previous) rememberLast(current)
        return current
    }

    private fun save(items: List<Server>) {
        val array = JSONArray()
        items.forEach { array.put(it.toJson()) }
        preferences.edit {
            putString(KEY_SERVERS, array.toString())
        }
    }

    private companion object {
        const val FILE_NAME = "nod_servers"
        const val KEY_SERVERS = "servers"
        const val KEY_LAST = "last"
    }
}

private fun String.sharesOriginWith(other: String): Boolean {
    val left = trim().toUri()
    val right = other.trim().toUri()
    return left.scheme == right.scheme && left.host == right.host && left.port == right.port
}
