package com.paygateway.sms

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test

class PayGatewayNotificationParserTest {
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
