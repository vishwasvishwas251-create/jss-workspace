# Build the JSS Workplace Android APK with Expo

This is the phone-app path. You can keep using Expo Go from VS Code to preview changes, then use Expo EAS Build to create an installable Android APK.

## First: the phone needs an online server

The APK cannot use `127.0.0.1` or `10.0.2.2` when the phone is on mobile data or a different Wi-Fi network. Those addresses point to a development computer or Android emulator. The app needs the public HTTPS API address from the hosting setup first. Follow [DEPLOY-TO-PHONE.md](DEPLOY-TO-PHONE.md) to publish the shared API and connect it to Atlas. You do not need to open the hosted website on the phone if you only want the APK.

## Then: build the APK with Expo

1. On your computer, extract the updated ZIP and open its `mobile` folder in VS Code.
2. Open VS Code’s Terminal menu and choose **New Terminal**. Make sure the terminal is in the `mobile` folder.
3. Sign in to the Expo account you already use:

   `npx eas-cli@latest login`

4. Link this mobile app to your Expo project (on first setup):

   `npx eas-cli@latest init`

5. Add the public API address to Expo’s **preview** environment. Replace the example with the service URL you got after hosting:

   `npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://YOUR-SERVICE.onrender.com/api --environment preview --visibility plaintext`

   The API address is okay to include in the app. Never use this setting for passwords, `MONGO_URI`, or `JWT_SECRET`. Expo includes `EXPO_PUBLIC_` values in the app bundle. [Expo environment settings](https://docs.expo.dev/eas/environment-variables/usage/)

6. Build the Android APK:

   `npx eas-cli@latest build --platform android --profile preview`

7. When Expo finishes, open its build link on the Android phone and install the APK. If Android asks, allow installation from the browser used to download the APK.

Expo may ask to create Android signing credentials the first time. Let Expo generate and manage them for this app; do not send credentials in chat.

## Expo Go and the APK

- **Expo Go** previews the app while the development project is running. It is useful for testing; it is not the finished installed APK.
- **EAS Build** creates the APK file that you install on the phone.
- The APK uses the public API address that was set before the build. If that address changes, build a new APK.
- OTA updates are available only after EAS Update is configured and a compatible APK is installed. Native app changes always need a new APK.

You need your Expo account, a public API URL, and access to the Atlas connection settings. Keep all passwords and database connection strings private.
