# Put JSS Workplace online and use it on a phone

Right now, `127.0.0.1` only means “this computer.” It cannot be used from a phone on mobile data or another Wi-Fi network. This project is prepared to run the website and API together at one secure public HTTPS address, with the existing MongoDB Atlas database.

**It is prepared for deployment, but it is not online yet.** A public link can only be created after you connect the clean source to your own GitHub and Render accounts and enter the Atlas connection string privately in Render. Do not send account passwords or connection strings in chat.

## What you need

- A GitHub account to store the clean project source.
- A Render account to host the website and shared Node API.
- Access to the MongoDB Atlas project and its current, rotated database connection string.
- For an installable Android APK, an Expo account. The phone website can be used without an Expo account.

Hosting providers may charge for service or usage. Render’s free web services sleep after 15 minutes without traffic and can take about a minute to wake; Render says free instances are for testing and hobby projects, not production. For reliable instant access, review an always-on plan before deploying. [Render free-service limits](https://render.com/docs/free)

## Publish the website

1. Extract this ZIP into a new folder. Use the clean ZIP, not a folder that contains a private `backend/.env` file.
2. Put the extracted project in a **private** GitHub repository. Never upload `backend/.env`, passwords, or database connection strings.
3. In Render, choose **New → Blueprint**, connect that repository, and select its branch. Render reads `render.yaml`, builds the web app, and starts the API. The Blueprint generates a private JWT secret and asks you to provide `MONGO_URI` securely in Render.
4. In Render, open the new service and its **Connect → Outbound** details. In MongoDB Atlas, add the displayed outbound IP ranges to **Network Access → IP Access List** so Atlas can accept the hosted server’s connection. Atlas recommends allowing the smallest ranges needed; don’t use `0.0.0.0/0` as a shortcut. [Render outbound addresses](https://render.com/docs/outbound-ip-addresses), [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/add-ip-address-to-list/)
5. Wait for the Render deploy to finish. Open `https://YOUR-SERVICE.onrender.com/health`; it should report that the database is connected. Then open `https://YOUR-SERVICE.onrender.com` for JSS Workplace.

Keep the service’s public URL. It is the address for phones and for the Android app configuration below. The public website and Android app will use the same hosted API and Atlas data.

## Use it on a phone

- Open the public HTTPS website address on the phone using Chrome or Safari. It will work over mobile data or any Wi-Fi connection.
- To add the website to the phone’s home screen, use the browser’s **Install app** or **Add to Home Screen** menu. This is the quickest app-like option and does not require a new APK.

## Build the Android app

The existing APK points at a local development address. To connect an installed Android app from anywhere, build a new APK with the public API address:

1. Sign in to your Expo account from a terminal in the `mobile` folder: `npx eas-cli@latest init`.
2. Set the public API address in Expo’s **preview** environment. Replace the example with the Render URL you received:

   `npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://YOUR-SERVICE.onrender.com/api --environment preview --visibility plaintext`

   This URL is public app configuration, not a password. Never put `MONGO_URI` or `JWT_SECRET` in an `EXPO_PUBLIC_` variable. Expo embeds `EXPO_PUBLIC_` values in the app bundle. [Expo environment variables](https://docs.expo.dev/eas/environment-variables/usage/)

3. Request a new APK: `npx eas-cli@latest build --platform android --profile preview`.
4. Install the APK from the completed Expo build link. A new APK is required to change the native app’s server address. OTA updates can only update compatible installed builds after EAS Update has been configured for your Expo project.

## If the website doesn’t connect

- Check the `/health` page first. If it says the database is disconnected or gives an error, check Render’s deploy logs and the Atlas IP access list.
- Ensure `MONGO_URI` is set as a private Render environment variable and uses the new database password.
- Keep `backend/.env` and all passwords private. The project’s clean ZIP contains no `.env` or `node_modules` files.
