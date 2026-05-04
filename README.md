Mijedu - Student Community Platform
🚀 Overview
Mijedu is a mobile-first student community platform built with React, Vite, Supabase, and Capacitor. It features real-time chat, community management, and a dedicated Super Admin "Gatekeeper" dashboard.

🛠 Tech Stack
Frontend: React (Vite)

Mobile Bridge: Capacitor (Android)

Backend/Database: Supabase

AI Tools: Lovable (UI/Logic), Cline (Builds/DevOps)

📦 Build Requirements
To ensure the Android APK builds correctly via GitHub Actions, the following environment settings are required:

Node.js: ^22.0.0

Package Manager: npm

Install Flag: --legacy-peer-deps (Required to resolve Vite 8 peer dependency conflicts).

📱 Mobile Build Instructions
To generate a local build for Android:

Sync Web Assets: npm run build

Initialize Android (if missing): npx cap add android

Sync Native Files: npx cap sync android

Open in Android Studio: npx cap open android

🔑 Admin Roles & Permissions
Support Chat: Accessible by all users with admin or super_admin roles.

Gatekeeper Dashboard: Strictly reserved for the super_admin role.

Note: Desktop view (1024px+) is optimized for high-level community management.

📁 Project Structure
/src - React components and application logic.

/android - Native Android project files.

/.github/workflows - Automated APK build instructions.
