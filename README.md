# JSS Workplace

Fresh source for a department-scoped JSS Workplace app: React web client, shared Express/MongoDB/Socket.IO API, and Expo Android client. Both clients use the same API and MongoDB database.

## Start the web app and API

### After setup: start the app

Open the folder you extracted and double-click **`Start-JSS-Workplace.bat`**. Keep the two black server windows open, then use the browser page it opens at `http://127.0.0.1:5175`. Do not double-click `Run-JSS-Workplace.ps1`—Windows may open that file in Notepad. If you see the source code in Notepad, close Notepad and double-click the `.bat` file instead.

1. Install Node.js 22 or newer, then unzip this folder somewhere easy to find, such as your Desktop.
2. In MongoDB Atlas, change the database user's password or create a new database user. The old connection details were exposed and must not be reused. Make a new administrator password too.
3. Double-click `Setup-JSS-Workplace.bat`. It asks for the new Atlas database password, admin email, and new admin password. The database password stays hidden as you type. It generates a private JWT secret on your PC, installs the app packages, and creates the administrator account. It saves settings in `backend\.env`; keep that file private.
4. Double-click `Run-JSS-Workplace.ps1`. It opens the API and web app, then opens the site at `http://127.0.0.1:5175`.
5. The API health check is `http://localhost:5050/health`.

The `.env.example` files contain placeholders only. In Atlas, allow connections from your network and URL-encode special characters in the database password if Atlas requires it. The setup script stores the settings in the local, ignored backend\\.env file and uses them to connect to Atlas to create your administrator account. Do not share that file.

## Use from a phone over the internet

`127.0.0.1` only works on the computer running the app. To use JSS Workplace from mobile data or another Wi-Fi network, publish the clean source with the included `render.yaml`, then configure Atlas and a new Android APK with the public URL. See [DEPLOY-TO-PHONE.md](DEPLOY-TO-PHONE.md) for beginner-friendly steps. The web app can also be installed from the phone browser’s **Add to Home Screen** menu after publishing.

If you want the installed Android APK through Expo, follow [APK-THROUGH-EXPO.md](APK-THROUGH-EXPO.md). Expo Go is for previewing; EAS Build creates the installable APK.

## What's included

- **Admin:** provisioned locally (not through public sign-up), reviews student, faculty and HOD registrations, and can view all tasks in the selected department. Admin can assign a task to one approved Student, Faculty member or HOD.
- **HOD:** can assign a task to one approved Faculty member or Student in their department.
- **Faculty:** can assign a task to one approved Student in their department.
- **Task privacy:** staff see tasks they created or that are assigned to them; students see tasks assigned to them. Admin can see all tasks in the selected department. Task assignment choices only include approved accounts in that department.
- **Fresh assignee list:** when Admin approves an account, the active task assignment list refreshes live. Opening the task form also checks for the latest approved names.
- **Student:** approved sign-in, sees assigned tasks, and moves them through To Do, In Progress, In Review and Done.
- **Department isolation:** API filters tasks and users by BCA, BSc or MCA. Faculty and students cannot request another department. Admin can choose a department.
- **Live updates:** Socket.IO publishes task changes only to authenticated department rooms.
- **Mobile:** Expo source shares the same authentication, API, task board and real-time events. On a physical phone, set `EXPO_PUBLIC_API_URL` to your computer's LAN address instead of `10.0.2.2`.

## Android and OTA updates

In `mobile`, copy `.env.example` to `.env` if needed, then run `npm install` and `npx expo install expo-updates`. Sign in to your own Expo account, then run `npx eas-cli@latest init` and `npx eas-cli@latest update:configure`. This fills in your personal EAS project ID, update URL and compatible update runtime; they cannot be created without your Expo account.

Run `npx eas-cli@latest build --platform android --profile preview` to request an internal APK. After a compatible build is installed, publish JavaScript and asset changes with `npx eas-cli@latest update --channel preview --message "Describe the change"`. Expo requires an account and project setup for those cloud actions. Native Android changes still need a new APK.

## Verification and limits

The React production build and backend syntax can be checked locally. Atlas connectivity, real account approval, cross-device live events, Android compilation and EAS publication require your rotated Atlas credentials, Android/EAS account and device testing. The source package does not claim an APK or cloud deployment has already been produced.




