const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Expo Config Plugin to add package visibility queries for UPI payment apps.
 * Required for Android 11+ (API 30+) so Razorpay / payment gateways can detect
 * and launch installed UPI apps (Google Pay, PhonePe, Paytm, BHIM, CRED, Amazon Pay).
 */
const withAndroidQueries = (config) => {
    return withAndroidManifest(config, (config) => {
        const androidManifest = config.modResults.manifest;

        if (!androidManifest.queries) {
            androidManifest.queries = [];
        }

        const upiPackages = [
            'com.google.android.apps.nbu.paisa.user', // Google Pay
            'com.phonepe.app',                         // PhonePe
            'net.one97.paytm',                         // Paytm
            'in.org.npci.upiapp',                     // BHIM
            'com.dreamplug.androidapp',                // CRED
            'in.amazon.mShop.android.shopping'        // Amazon Pay
        ];

        androidManifest.queries.push({
            intent: [
                {
                    action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
                    data: [{ $: { 'android:scheme': 'upi' } }],
                },
                {
                    action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
                    data: [{ $: { 'android:scheme': 'mailto' } }],
                }
            ],
            package: upiPackages.map((pkg) => ({
                $: { 'android:name': pkg }
            }))
        });

        return config;
    });
};

module.exports = withAndroidQueries;
