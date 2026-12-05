package com.paygateway.sms

import android.Manifest
import android.content.Context
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import android.provider.Telephony
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class PayGatewaySmsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PayGatewaySms")

    AsyncFunction("readPaymentAlerts") { senderIds: List<String>, maxResults: Int ->
      val allowedSenders = senderIds
        .map(String::trim)
        .filter(String::isNotEmpty)
        .distinct()
        .take(20)

      if (allowedSenders.isEmpty()) {
        throw IllegalArgumentException("Add an authorized payment sender before syncing.")
      }

      if (context.checkSelfPermission(Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) {
        throw SecurityException("SMS permission is not granted.")
      }

      val safeLimit = maxResults.coerceIn(1, MAX_RESULTS)
      val selection = "${Telephony.Sms.ADDRESS} IN (${allowedSenders.joinToString(",") { "?" }})"
      val projection = arrayOf(
        Telephony.Sms.ADDRESS,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE
      )
      val alerts = mutableListOf<Map<String, Any>>()
      var scannedRows = 0
      val cursor = context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        selection,
        allowedSenders.toTypedArray(),
        "${Telephony.Sms.DATE} DESC"
      )

      cursor?.use { rows ->
        val senderIndex = rows.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val bodyIndex = rows.getColumnIndexOrThrow(Telephony.Sms.BODY)
        val dateIndex = rows.getColumnIndexOrThrow(Telephony.Sms.DATE)

        while (rows.moveToNext() && alerts.size < safeLimit && scannedRows < safeLimit * MAX_SCAN_MULTIPLIER) {
          scannedRows += 1
          val senderId = rows.getString(senderIndex) ?: continue
          val body = rows.getString(bodyIndex) ?: continue
          val timestamp = rows.getLong(dateIndex)
          parsePaymentAlert(senderId, body, timestamp)?.let(alerts::add)
        }
      }

      alerts
    }

    AsyncFunction("hasNotificationAccess") {
      hasNotificationAccess(context)
    }

    AsyncFunction("openNotificationAccessSettings") {
      context.startActivity(
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }

    AsyncFunction("openAppDetailsSettings") {
      context.startActivity(
        Intent(
          Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
          Uri.fromParts("package", context.packageName, null),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }

    AsyncFunction("getSupportedNotificationApps") {
      PaymentNotificationStore.supportedApps(context)
    }

    AsyncFunction("configureNotificationSync") {
        accountId: String,
        apiBaseUrl: String,
        authToken: String,
        allowedPackages: List<String> ->
      PaymentNotificationStore.configure(
        context,
        accountId,
        apiBaseUrl,
        authToken,
        allowedPackages,
      )
    }

    AsyncFunction("clearNotificationSync") {
      PaymentNotificationStore.clearConfiguration(context)
    }

    AsyncFunction("readNotificationPaymentAlerts") {
        accountId: String,
        maxResults: Int ->
      if (!hasNotificationAccess(context)) {
        throw SecurityException("Notification access is not enabled.")
      }
      if (PaymentNotificationStore.activeAccountId(context) != accountId) {
        throw SecurityException("Notification sync is not configured for this account.")
      }
      PaymentNotificationStore.queuedAlerts(context, accountId, maxResults)
        .filter { it["packageName"] in PaymentNotificationStore.allowedPackages(context, accountId) }
    }

    AsyncFunction("acknowledgeNotificationPaymentAlerts") {
        accountId: String,
        ids: List<String> ->
      PaymentNotificationStore.acknowledgeAlerts(context, accountId, ids.toSet())
    }
  }

  private fun hasNotificationAccess(context: Context): Boolean {
    val expected = ComponentName(context, PayGatewayNotificationListener::class.java)
    val enabledListeners = Settings.Secure.getString(
      context.contentResolver,
      "enabled_notification_listeners",
    ).orEmpty()
    return enabledListeners.split(':').any { entry ->
      ComponentName.unflattenFromString(entry) == expected
    }
  }

  private fun parsePaymentAlert(senderId: String, body: String, timestamp: Long): Map<String, Any>? {
    if (OTP_PATTERN.containsMatchIn(body)) return null

    val direction = when {
      CREDIT_PATTERN.containsMatchIn(body) -> "credit"
      DEBIT_PATTERN.containsMatchIn(body) -> "debit"
      else -> return null
    }
    val amountText = AMOUNT_PATTERN.find(body)?.groupValues?.getOrNull(1) ?: return null
    val amount = amountText.replace(",", "").toDoubleOrNull()
      ?.takeIf { it > 0 && it <= MAX_AMOUNT }
      ?: return null
    val reference = REFERENCE_PATTERN.find(body)?.groupValues?.getOrNull(1)

    val identity = "$senderId|$timestamp|$amountText|${reference.orEmpty()}"
    val alert = mutableMapOf<String, Any>(
      "id" to UUID.nameUUIDFromBytes(identity.toByteArray()).toString(),
      "senderId" to senderId,
      "amount" to amount,
      "direction" to direction,
      "timestamp" to timestamp.toDouble()
    )
    reference?.let { alert["reference"] = it }
    return alert
  }

  private companion object {
    const val MAX_RESULTS = 300
    const val MAX_SCAN_MULTIPLIER = 10
    const val MAX_AMOUNT = 100_000_000.0
    val OTP_PATTERN = Regex(
      """(?i)\b(?:otp|one[ -]?time password|verification code|passcode|security code)\b|do not share"""
    )
    val CREDIT_PATTERN = Regex("""(?i)\b(?:credited|credit|received|deposited)\b""")
    val DEBIT_PATTERN = Regex("""(?i)\b(?:debited|debit|deducted|withdrawn|paid|sent)\b""")
    val AMOUNT_PATTERN = Regex("""(?i)(?:INR|Rs\.?|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""")
    val REFERENCE_PATTERN = Regex(
      """(?i)\b(?:UPI\s*(?:ref(?:erence)?|txn|transaction)?|UTR|RRN|reference|txn(?:\s*id)?)\s*(?:no\.?|id|number)?\s*[:#-]?\s*([A-Z0-9-]{6,})\b"""
    )
  }
}
