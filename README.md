# JSS Workplace

Fresh source for a department-scoped JSS Workplace app: React web client, shared Express/MongoDB/Socket.IO API, and Expo Android client. Both clients use the same API and MongoDB database.

## Start the web app and API

### Start here

1. Unzip this folder somewhere easy to find, such as your Desktop.
2. Install Node.js 22 or newer if it is not already installed.
3. In MongoDB Atlas, change the database user's password or create a new database user. The old connection details were exposed and must not be reused. Make a new administrator password too.
4. Double-click **`Setup-JSS-Workplace.bat`** once. It asks for your Atlas database username and new password, administrator email, and a new administrator password. Passwords stay hidden while typed. It creates the private `backend\.env`, installs packages, and provisions the admin account. Keep the generated `backend\.env` private.
5. When setup says it is finished, close the setup window and double-click **`Start-JSS-Workplace.bat`**. Leave the two server windows open while using the app. The browser opens at `http://127.0.0.1:5175`.

You do **not** need to copy `.env.example` or make an `.env` file yourself. The example file is a template; setup creates the private file automatically. To stop the local app, close both server windows. The API health check is `http://localhost:5050/health`.

The `.env.example` files contain placeholders only. In Atlas, allow connections from your network and URL-encode special characters in the database password if Atlas requires it. The setup script stores the settings in the local, ignored `backend\\.env` file and uses them to connect to Atlas to create your administrator account. Do not share that file.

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
- **Profiles:** each account can edit its display name, phone and project-related bio; email, role and department are shown as account details.
- **Mobile:** Expo source shares the same authentication, API, task board and real-time events, and invite-code dialogs include a one-tap copy action. On a physical phone, set `EXPO_PUBLIC_API_URL` to your computer's LAN address instead of `10.0.2.2`.

## Enable password reset email

1. Create a Resend account and verify an email-sending domain that you control. Follow the DNS verification instructions Resend gives you.
2. Create a Resend API key with permission to send email. Keep it private.
3. In Render, open the JSS Workplace service, choose **Environment**, and add `RESEND_API_KEY` (your key) and `MAIL_FROM` (for example, `JSS Workplace <no-reply@your-verified-domain>`). Do not use the example text literally; use your verified domain.
4. Save the settings and let Render redeploy.
5. In the app or website, select **Forgot password?**, enter the account email, and use the 8-digit code that arrives. Codes expire after 10 minutes.

For local development, add both values to `backend\.env`, never `.env.example`. The API sends reset email through Resend’s official `POST /emails` endpoint.

## Android and OTA updates

In `mobile`, copy `.env.example` to `.env` if needed, then run `npm install` and `npx expo install expo-updates`. Sign in to your own Expo account, then run `npx eas-cli@latest init` and `npx eas-cli@latest update:configure`. This fills in your personal EAS project ID, update URL and compatible update runtime; they cannot be created without your Expo account.

Run `npx eas-cli@latest build --platform android --profile preview` to request an internal APK. After a compatible build is installed, publish JavaScript and asset changes with `npx eas-cli@latest update --channel preview --message "Describe the change"`. Expo requires an account and project setup for those cloud actions. Native Android changes still need a new APK.

## Verification and limits

The React production build and backend syntax can be checked locally. Atlas connectivity, real account approval, cross-device live events, Android compilation and EAS publication require your rotated Atlas credentials, Android/EAS account and device testing. The source package does not claim an APK or cloud deployment has already been produced. Password reset uses Resend. The account email and one-time code are sent to Resend for delivery. To activate it, verify a domain you control in Resend, create an API key, then add RESEND_API_KEY and MAIL_FROM privately in Render Environment. MAIL_FROM must be an address under that verified domain. For local runs, add the same two values privately to backend\.env. Never put the API key in GitHub or a shared project file. The code expires after 10 minutes and is limited to five guesses.





## Interactive mobile task workflow

The mobile app uses a separate Create screen opened from the + button. It supports due dates, urgency and workflow colors, animated press feedback, invite-code viewing for Admin, invite-code joining for approved users, and leaving assigned tasks. The mobile app defaults to the deployed HTTPS API at https://jss-workplace.onrender.com/api so it works over different internet connections; EXPO_PUBLIC_API_URL can override that endpoint. For the complete Android build steps, read MOBILE-REFRESH.md and APK-THROUGH-EXPO.md.

