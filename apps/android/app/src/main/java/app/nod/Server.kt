package app.nod

import org.json.JSONObject

data class Server(
    val name: String,
    val url: String,
    val addedAt: Long,
) {
    fun toJson(): JSONObject = JSONObject()
        .put(KEY_NAME, name)
        .put(KEY_URL, url)
        .put(KEY_ADDED, addedAt)

    companion object {
        private const val KEY_NAME = "name"
        private const val KEY_URL = "url"
        private const val KEY_ADDED = "addedAt"

        fun fromJson(json: JSONObject): Server? {
            val name = json.optString(KEY_NAME).trim()
            val url = json.optString(KEY_URL).trim()
            if (name.isEmpty() || url.isEmpty()) return null
            return Server(name, url, json.optLong(KEY_ADDED, 0L))
        }
    }
}
