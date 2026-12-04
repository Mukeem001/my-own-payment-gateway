package com.paygateway.sms

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNotEquals
import org.junit.Test
import java.nio.charset.StandardCharsets
import java.util.UUID

class PayGatewayNotificationParserTest {
  @Test
  fun famIncomingPaymentIsParsedAsCredit() {
    val alert = PaymentNotificationParser.parse(
      packageName = "com.fampay.in",
      appName = "FamApp",
      content = "You got #fampaid MUKEEM sent ₹1.79",
      timestamp = 1_000L,
    )

    assertNotNull(alert)
    assertEquals("credit", alert?.get("direction"))
    assertEquals(1.79, alert?.get("amount") as Double, 0.0001)
  }

  @Test
  fun famIncomingPaymentCanBeResyncedAfterLegacyDebitClassification() {
    val alert = PaymentNotificationParser.parse(
      packageName = "com.fampay.in",
      appName = "FamApp",
      content = "You got #fampay MUKEEM sent ₹1.79",
      timestamp = 1_000L,
    )
    val oldDebitId = UUID.nameUUIDFromBytes(
      "com.fampay.in|1000|1.79|".toByteArray(StandardCharsets.UTF_8),
    ).toString()

    assertNotNull(alert)
    assertEquals("credit", alert?.get("direction"))
    assertNotEquals(oldDebitId, alert?.get("id"))
  }

  @Test
  fun otherAppsStillTreatSentAsDebit() {
    val alert = PaymentNotificationParser.parse(
      packageName = "com.phonepe.app",
      appName = "PhonePe",
      content = "Payment sent ₹1.79",
      timestamp = 1_000L,
    )

    assertNotNull(alert)
    assertEquals("debit", alert?.get("direction"))
  }

  @Test
  fun bothAmazonAppPackageVariantsParsePaymentNotifications() {
    listOf("com.amazon.mShop.android.shopping", "in.amazon.mShop.android.shopping").forEach { packageName ->
      val alert = PaymentNotificationParser.parse(
        packageName = packageName,
        appName = "Amazon Pay",
        content = "Amazon Pay: You received ₹420.00 in your Amazon Pay balance",
        timestamp = 2_000L,
      )

      assertEquals("Amazon Pay", SupportedNotificationApps.labels[packageName])
      assertNotNull(alert)
      assertEquals("credit", alert?.get("direction"))
      assertEquals(420.0, alert?.get("amount") as Double, 0.0001)
    }
  }
}
