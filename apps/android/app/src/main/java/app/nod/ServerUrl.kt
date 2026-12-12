package app.nod

import androidx.annotation.StringRes
import androidx.core.net.toUri

object ServerUrl {

    enum class Problem(@param:StringRes val message: Int) {
        EMPTY(R.string.url_error_empty),
        NOT_A_URL(R.string.url_error_not_a_url),
        UNSUPPORTED_SCHEME(R.string.url_error_scheme),
        MISSING_HOST(R.string.url_error_host),
        UNSECURE_LOCAL(R.string.url_error_local),
    }

    sealed interface Result {
        data class Valid(val url: String) : Result
        data class Invalid(val problem: Problem) : Result
    }

    private val schemePrefix = Regex("^[a-zA-Z][a-zA-Z0-9+.\\-]*://")

    fun check(raw: String): Result {
        val value = raw.trim()
        if (value.isEmpty()) return Result.Invalid(Problem.EMPTY)
        if (!schemePrefix.containsMatchIn(value)) return Result.Invalid(Problem.NOT_A_URL)
        val uri = value.toUri()
        val host = uri.host?.lowercase().orEmpty()
        if (host.isEmpty()) return Result.Invalid(Problem.MISSING_HOST)
        return when (uri.scheme?.lowercase()) {
            "https" -> Result.Valid(value)
            "http" -> if (host == "127.0.0.1" || host == "localhost") {
                Result.Valid(value)
            } else {
                Result.Invalid(Problem.UNSECURE_LOCAL)
            }
            else -> Result.Invalid(Problem.UNSUPPORTED_SCHEME)
        }
    }

    fun suggestedName(raw: String): String {
        val host = raw.trim().toUri().host?.lowercase().orEmpty()
        if (host.isEmpty()) return ""
        if (host == "127.0.0.1" || host == "localhost") return "Nod local"
        if (host.contains(':')) return host
        val labels = host.split('.').filter { it.isNotEmpty() }
        if (labels.size == 4 && labels.all { it.toIntOrNull() != null }) return host
        val base = if (labels.size > 2) labels.dropLast(2).joinToString(".") else host
        return base.replace('-', ' ').trim().ifEmpty { host }
    }
}
