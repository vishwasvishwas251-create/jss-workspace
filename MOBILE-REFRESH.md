# JSS Workplace mobile refresh

This release adds role-based dashboards, a Kanban task board and task discussions in the Expo app, with an orange, navy and white design. Sign-in, task activity and discussion errors are shown inline with retry guidance instead of repeatedly opening system dialogs.

## Role dashboards

- HODs see department-wide workflow, faculty task progress, department counts and recent task activity. The API limits this visibility to the HOD department.
- Faculty see their own workload and progress for students on tasks they created.
- Students see their assigned task totals and recent task activity.
- All roles use the same role-filtered backend; the app has no timetable, attendance or coursework assignment modules.

## Task features

- Create is opened from the **+ Create** button in bottom navigation or the **+ Create a task** board button. It is a separate screen, not an always-open form.
- Tasks support an optional due date entered as `YYYY-MM-DD`, priority, role and approved assignee selection.
- Task cards open a detail screen with assignees, due date, invite-code access for Admin and task comments shared only with users who can access the task.
- Task creation and task details read the invite code from the API response; if the server version does not provide it, the app explains that the backend needs updating instead of showing `undefined`.
- Cards show colored priority labels (Urgent red, High orange, Medium amber, Low green) and colored workflow badges for To Do, In Progress, In Review and Done.
- Assigned users can move their own task and leave it. Admin can see task details and open **View invite code** to show a shareable code. Approved users in the matching department and role can join using that code.
- Buttons animate with a spring press response and Android ripple. The drawer, screens, task controls, settings and approvals are interactive.
- Task activity, admin approval history, staff reports, dark/light setting and live task synchronization are included.

## Build a new APK

1. Open this project’s `mobile` folder in VS Code terminal. Run `npm install` only if needed.
2. Run `npx eas-cli@latest build --platform android --profile preview` and wait for the cloud build to finish. If EAS asks to initialize Git, answer **yes**; when it shows `Commit message: Initial commit`, press **Enter**. Sign in to the Expo account that owns the linked EAS project if prompted.
3. Open the build link EAS prints, download the APK, and install it on the phone. This release is version 1.3.1 / Android version code 5.
4. Publish backend source changes to the GitHub repository connected to Render and wait for its deployment before trying the new APIs. Do not commit `.env` or put secrets in the ZIP.

EAS Build is a cloud operation and needs working internet/DNS and Expo access. The source package does not contain a newly built APK. OTA updates apply only to JavaScript/assets that match the installed app’s runtime; native changes need a new APK.
