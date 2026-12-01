package com.paygateway.sms

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class PayGatewayNotificationListener : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    activeNotifications?.forEach(::processNotification)
  }

  override fun onNotificationPosted(sbn: StatusBarNotification) {
    processNotification(sbn)
  }

  private fun processNotification(sbn: StatusBarNotification) {
    val packageName = sbn.packageName
    if (packageName == applicationContext.packageName) return

    val appName = PaymentNotificationStore.appName(applicationContext, packageName)
    PaymentNotificationStore.rememberApp(applicationContext, packageName, appName)

    val accountId = PaymentNotificationStore.activeAccountId(applicationContext) ?: return
    if (packageName !in PaymentNotificationStore.allowedPackages(applicationContext, accountId)) return

    val content = notificationText(sbn.notification.extras)
    if (content.isBlank() || PaymentNotificationParser.isOtp(content)) return
    val alert = PaymentNotificationParser.parse(
      packageName = packageName,
      appName = appName,
      content = content,
      timestamp = sbn.postTime,
    ) ?: return

    PaymentNotificationStore.appendAlert(applicationContext, accountId, alert)
    NotificationSyncClient.syncPending(applicationContext)
  }

  private fun notificationText(extras: Bundle): String {
    val parts = mutableListOf<String>()
    listOf(
      Notification.EXTRA_TITLE,
      Notification.EXTRA_TEXT,
      Notification.EXTRA_BIG_TEXT,
      Notification.EXTRA_SUB_TEXT,
    ).forEach { key ->
      extras.getCharSequence(key)?.toString()?.takeIf(String::isNotBlank)?.let(parts::add)
    }
    extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
      ?.map(CharSequence::toString)
      ?.filter(String::isNotBlank)
      ?.let(parts::addAll)
    return parts.joinToString(" ")
  }
}

internal object PaymentNotificationParser {
  private val otpPattern = Regex(
    """(?i)\b(?:otp|one[ -]?time password|verification code|passcode|security code)\b|do not share"""
  )
  private val creditPattern = Regex(
    """(?i)\b(?:credited|credit|received|deposited|added to your account)\b"""
  )
  private val debitPattern = Regex(
    """(?i)\b(?:debited|debit|deducted|withdrawn|paid|sent)\b"""
  )
  private val amountPattern = Regex("""(?i)(?:INR|Rs\.?|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""")
  private val referencePattern = Regex(
    """(?i)\b(?:UPI\s*(?:ref(?:erence)?|txn|transaction)?|UTR|RRN|reference|txn(?:\s*id)?)\s*(?:no\.?|id|number)?\s*[:#-]?\s*([A-Z0-9-]{6,})\b"""
  )

  fun isOtp(content: String) = otpPattern.containsMatchIn(content)

  fun parse(
    packageName: String,
    appName: String,
    content: String,
    timestamp: Long,
  ): Map<String, Any>? {
    val direction = when {
      creditPattern.containsMatchIn(content) -> "credit"
      debitPattern.containsMatchIn(content) -> "debit"
      else -> return null
    }
    val amountText = amountPattern.find(content)?.groupValues?.getOrNull(1) ?: return null
    val amount = amountText.replace(",", "").toDoubleOrNull()
      ?.takeIf { it > 0 && it <= 100_000_000.0 }
      ?: return null
    val reference = referencePattern.find(content)?.groupValues?.getOrNull(1)
    val identity = "$packageName|$timestamp|$amountText|${reference.orEmpty()}"
    val alert = mutableMapOf<String, Any>(
      "id" to UUID.nameUUIDFromBytes(identity.toByteArray(StandardCharsets.UTF_8)).toString(),
      "packageName" to packageName,
      "appName" to appName,
      "amount" to amount,
      "direction" to direction,
      "timestamp" to timestamp.toDouble(),
    )
    reference?.let { alert["reference"] = it }
    return alert
  }
}

internal data class NotificationSyncConfig(
  val accountId: String,
  val apiBaseUrl: String,
  val token: String,
  val allowedPackages: Set<String>,
)

internal object PaymentNotificationStore {
  private const val PREFS_NAME = "pay_gateway_notification_monitor"
  private const val ACTIVE_ACCOUNT_KEY = "active_account_id"
  private const val OBSERVED_APPS_KEY = "observed_apps"
  private const val API_BASE_URL_KEY = "api_base_url"
  private const val ENCRYPTED_TOKEN_KEY = "encrypted_auth_token"
  private const val KEY_ALIAS = "pay_gateway_notification_auth"
  private const val MAX_OBSERVED_APPS = 100
  private const val MAX_QUEUED_ALERTS = 300

  private fun preferences(context: Context) =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private fun accountKey(prefix: String, accountId: String) = "${prefix}_$accountId"

  fun activeAccountId(context: Context) =
    preferences(context).getString(ACTIVE_ACCOUNT_KEY, null)

  fun allowedPackages(context: Context, accountId: String): Set<String> =
    preferences(context).getStringSet(accountKey("allowed_packages", accountId), emptySet())
      ?.toSet() ?: emptySet()

  fun setActiveAccount(context: Context, accountId: String?) {
    preferences(context).edit().putString(ACTIVE_ACCOUNT_KEY, accountId).apply()
  }

  fun configure(
    context: Context,
    accountId: String,
    apiBaseUrl: String,
    token: String,
    allowedPackages: List<String>,
  ) {
    require(accountId.matches(Regex("^[A-Fa-f0-9]{24}$"))) { "Invalid account ID." }
    val parsedUrl = Uri.parse(apiBaseUrl)
    require(parsedUrl.scheme in setOf("https", "http") && !parsedUrl.host.isNullOrBlank()) {
      "Notification sync requires a valid HTTP(S) backend URL."
    }
    require(token.isNotBlank()) { "An authentication token is required." }
    require(allowedPackages.size <= 20 && allowedPackages.all(::isValidPackageName)) {
      "Provide up to 20 valid authorized app packages."
    }

    val prefs = preferences(context)
    val encryptedToken = encryptToken(token)
    prefs.edit()
      .putString(ACTIVE_ACCOUNT_KEY, accountId)
      .putString(API_BASE_URL_KEY, apiBaseUrl.trimEnd('/'))
      .putString(ENCRYPTED_TOKEN_KEY, encryptedToken)
      .putStringSet(accountKey("allowed_packages", accountId), allowedPackages.toSet())
      .apply()
    discardUnselectedAlerts(context, accountId, allowedPackages.toSet())
    NotificationSyncClient.syncPending(context)
  }

  fun clearConfiguration(context: Context) {
    preferences(context).edit()
      .remove(ACTIVE_ACCOUNT_KEY)
      .remove(API_BASE_URL_KEY)
      .remove(ENCRYPTED_TOKEN_KEY)
      .apply()
  }

  fun syncConfig(context: Context): NotificationSyncConfig? {
    val prefs = preferences(context)
    val accountId = prefs.getString(ACTIVE_ACCOUNT_KEY, null) ?: return null
    val apiBaseUrl = prefs.getString(API_BASE_URL_KEY, null) ?: return null
    val encryptedToken = prefs.getString(ENCRYPTED_TOKEN_KEY, null) ?: return null
    val token = decryptToken(encryptedToken)
    return NotificationSyncConfig(
      accountId = accountId,
      apiBaseUrl = apiBaseUrl,
      token = token,
      allowedPackages = allowedPackages(context, accountId),
    )
  }

  @Synchronized
  fun rememberApp(context: Context, packageName: String, appName: String) {
    val prefs = preferences(context)
    val apps = JSONArray(prefs.getString(OBSERVED_APPS_KEY, "[]"))
    val updated = JSONArray()
    var found = false
    for (index in 0 until apps.length()) {
      val app = apps.optJSONObject(index) ?: continue
      if (app.optString("packageName") == packageName) {
        updated.put(JSONObject().put("packageName", packageName).put("appName", appName))
        found = true
      } else {
        updated.put(app)
      }
    }
    if (!found) updated.put(JSONObject().put("packageName", packageName).put("appName", appName))
    val bounded = JSONArray()
    val first = (updated.length() - MAX_OBSERVED_APPS).coerceAtLeast(0)
    for (index in first until updated.length()) bounded.put(updated.getJSONObject(index))
    prefs.edit().putString(OBSERVED_APPS_KEY, bounded.toString()).apply()
  }

  fun observedApps(context: Context): List<Map<String, String>> {
    val apps = JSONArray(preferences(context).getString(OBSERVED_APPS_KEY, "[]"))
    return (0 until apps.length()).mapNotNull { index ->
      val app = apps.optJSONObject(index) ?: return@mapNotNull null
      val packageName = app.optString("packageName").takeIf(::isValidPackageName)
        ?: return@mapNotNull null
      val appName = app.optString("appName").takeIf(String::isNotBlank) ?: packageName
      mapOf("packageName" to packageName, "appName" to appName)
    }.sortedBy { it["appName"]?.lowercase() }
  }

  @Synchronized
  fun appendAlert(context: Context, accountId: String, alert: Map<String, Any>) {
    val prefs = preferences(context)
    val key = accountKey("payment_alerts", accountId)
    val queue = JSONArray(prefs.getString(key, "[]"))
    val id = alert["id"] as? String ?: return
    if ((0 until queue.length()).any { queue.optJSONObject(it)?.optString("id") == id }) return
    queue.put(JSONObject(alert))
    val bounded = JSONArray()
    val first = (queue.length() - MAX_QUEUED_ALERTS).coerceAtLeast(0)
    for (index in first until queue.length()) bounded.put(queue.getJSONObject(index))
    prefs.edit().putString(key, bounded.toString()).apply()
  }

  fun queuedAlerts(context: Context, accountId: String, maxResults: Int): List<Map<String, Any>> {
    val queue = JSONArray(
      preferences(context).getString(accountKey("payment_alerts", accountId), "[]"),
    )
    val first = (queue.length() - maxResults.coerceIn(1, MAX_QUEUED_ALERTS)).coerceAtLeast(0)
    return (first until queue.length()).mapNotNull { index ->
      val alert = queue.optJSONObject(index) ?: return@mapNotNull null
      val result = mutableMapOf<String, Any>(
        "id" to alert.optString("id"),
        "packageName" to alert.optString("packageName"),
        "appName" to alert.optString("appName"),
        "amount" to alert.optDouble("amount"),
        "direction" to alert.optString("direction"),
        "timestamp" to alert.optDouble("timestamp"),
      )
      alert.optString("reference").takeIf(String::isNotBlank)?.let { result["reference"] = it }
      result
    }
  }

  @Synchronized
  fun acknowledgeAlerts(context: Context, accountId: String, ids: Set<String>) {
    val prefs = preferences(context)
    val key = accountKey("payment_alerts", accountId)
    val queue = JSONArray(prefs.getString(key, "[]"))
    val remaining = JSONArray()
    for (index in 0 until queue.length()) {
      val alert = queue.optJSONObject(index) ?: continue
      if (alert.optString("id") !in ids) remaining.put(alert)
    }
    prefs.edit().putString(key, remaining.toString()).apply()
  }

  @Synchronized
  private fun discardUnselectedAlerts(context: Context, accountId: String, allowed: Set<String>) {
    val prefs = preferences(context)
    val key = accountKey("payment_alerts", accountId)
    val queue = JSONArray(prefs.getString(key, "[]"))
    val retained = JSONArray()
    for (index in 0 until queue.length()) {
      val alert = queue.optJSONObject(index) ?: continue
      if (alert.optString("packageName") in allowed) retained.put(alert)
    }
    prefs.edit().putString(key, retained.toString()).apply()
  }

  fun appName(context: Context, packageName: String): String =
    try {
      context.packageManager.getApplicationLabel(
        context.packageManager.getApplicationInfo(packageName, 0),
      ).toString().trim().take(80).ifBlank { packageName.take(80) }
    } catch (_: PackageManager.NameNotFoundException) {
      packageName.take(80)
    }

  private fun isValidPackageName(value: String) =
    value.length <= 255 && value.matches(Regex("^[A-Za-z0-9_]+(?:\\.[A-Za-z0-9_]+)+$"))

  private fun encryptToken(token: String): String {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, secretKey())
    val encrypted = cipher.doFinal(token.toByteArray(StandardCharsets.UTF_8))
    return Base64.encodeToString(cipher.iv + encrypted, Base64.NO_WRAP)
  }

  private fun decryptToken(value: String): String {
    val bytes = Base64.decode(value, Base64.NO_WRAP)
    require(bytes.size > GCM_IV_LENGTH) { "Saved notification sync credentials are invalid." }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(
      Cipher.DECRYPT_MODE,
      secretKey(),
      GCMParameterSpec(GCM_TAG_LENGTH_BITS, bytes.copyOfRange(0, GCM_IV_LENGTH)),
    )
    return String(cipher.doFinal(bytes.copyOfRange(GCM_IV_LENGTH, bytes.size)), StandardCharsets.UTF_8)
  }

  private fun secretKey(): SecretKey {
    val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    if (keyStore.containsAlias(KEY_ALIAS)) return keyStore.getKey(KEY_ALIAS, null) as SecretKey
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    generator.init(
      KeyGenParameterSpec.Builder(
        KEY_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setRandomizedEncryptionRequired(true)
        .build(),
    )
    return generator.generateKey()
  }

  private const val GCM_IV_LENGTH = 12
  private const val GCM_TAG_LENGTH_BITS = 128
}

internal object NotificationSyncClient {
  private val executor = Executors.newSingleThreadExecutor()
  private val syncing = AtomicBoolean(false)

  fun syncPending(context: Context) {
    if (!syncing.compareAndSet(false, true)) return
    executor.execute {
      var shouldContinue = false
      try {
        shouldContinue = syncPendingNow(context.applicationContext)
      } catch (error: Exception) {
        Log.e("PayGatewayNotification", "Unable to upload parsed payment notification metadata.", error)
      } finally {
        syncing.set(false)
        if (shouldContinue) syncPending(context.applicationContext)
      }
    }
  }

  private fun syncPendingNow(context: Context): Boolean {
    val config = PaymentNotificationStore.syncConfig(context) ?: return false
    if (config.allowedPackages.isEmpty()) return false
    val alerts = PaymentNotificationStore.queuedAlerts(context, config.accountId, 300)
      .filter { it["packageName"] in config.allowedPackages }
    if (alerts.isEmpty()) return false

    val transactions = JSONArray()
    alerts.forEach { alert ->
      val item = JSONObject()
        .put("id", alert["id"])
        .put("packageName", alert["packageName"])
        .put("appName", alert["appName"])
        .put("amount", alert["amount"])
        .put("direction", alert["direction"])
        .put("timestamp", alert["timestamp"])
      (alert["reference"] as? String)?.let { item.put("reference", it) }
      transactions.put(item)
    }

    val connection = URL("${config.apiBaseUrl}/api/transactions/notification-sync")
      .openConnection() as HttpURLConnection
    try {
      connection.requestMethod = "POST"
      connection.connectTimeout = 8_000
      connection.readTimeout = 8_000
      connection.instanceFollowRedirects = false
      connection.setRequestProperty("Accept", "application/json")
      connection.setRequestProperty("Content-Type", "application/json")
      connection.setRequestProperty("Authorization", "Bearer ${config.token}")
      connection.doOutput = true
      connection.outputStream.use { output ->
        output.write(
          JSONObject().put("transactions", transactions).toString()
            .toByteArray(StandardCharsets.UTF_8),
        )
      }
      val responseCode = connection.responseCode
      if (responseCode in 200..299) {
        PaymentNotificationStore.acknowledgeAlerts(
          context,
          config.accountId,
          alerts.mapNotNull { it["id"] as? String }.toSet(),
        )
        return PaymentNotificationStore.queuedAlerts(context, config.accountId, 300)
          .any { it["packageName"] in config.allowedPackages }
      } else {
        connection.errorStream?.close()
        Log.w("PayGatewayNotification", "Payment notification sync returned HTTP $responseCode.")
      }
    } catch (error: IOException) {
      Log.w("PayGatewayNotification", "Payment notification sync is unavailable; metadata remains queued.", error)
    } finally {
      connection.disconnect()
    }
    return false
  }
}
