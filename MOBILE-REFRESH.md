# JSS Workplace mobile refresh

This update adds a role-aware navigation drawer, a refreshed orange/navy interface, an account approval log for Admin, task activity history for each account, Faculty/HOD reports, and a saved Light/Dark appearance setting.

## What is included

- Students see tasks assigned to them, can move those tasks through the four workflow columns, and can view their activity history.
- Faculty and HOD see department tasks they created or were assigned, can create/assign tasks according to their role, and can view workflow reports and activity history.
- Admin can switch departments, review account requests, inspect approval decisions, and view department tasks and reports.
- The phone continues to use the hosted JSS Workplace API configured in the EAS `preview` environment. Android and web therefore continue to use the same API and database.

## Publish the updated Android app

1. Open the **JSS-Workplace-Fresh-Source** folder in VS Code (the hyphenated folder used for the current project).
2. Replace its source with the files from this updated folder, keeping your local `backend/.env` private and out of GitHub. Do not copy `.env` into any ZIP or repository.
3. In the VS Code terminal, open the `mobile` folder and run `npm install` once.
4. Start a new APK build with `npx eas-cli@latest build --platform android --profile preview` and accept the prompts. EAS uploads and builds it in the cloud; completion time depends on EAS queue/build capacity.
5. Install the newly generated APK on the phone. You can use EAS Update later for JavaScript and asset changes that match the installed native runtime. Native dependency/configuration changes require another APK.

## Deploy the history API

The mobile history screens call new endpoints in the backend. Push the updated `backend` source to the connected GitHub repository and let Render deploy it before relying on approval/task history. The existing `MONGO_URI` and `JWT_SECRET` must be entered only in Render's private Environment settings, not in code or GitHub. Do not reuse the database password or application password that appeared in screenshots; rotate exposed credentials.

## Important

No new APK or cloud deployment is included in this source package. The source must be pushed to the repository and built/deployed through the user's own GitHub, Render, and Expo accounts. Reports summarize the tasks the signed-in user is authorized to see; they do not expose other departments' tasks.
