# Setting up the site

You do this once. It needs a Google account and this GitHub repository. Everything here is free.

For Backspace, step 1 is done except for point 7, and the settings file already points at the right project.

## 1. Make the database

1. Go to [supabase.com](https://supabase.com) and sign up. "Continue with GitHub" is quickest.
2. Click **New project**. Name it `backspace`. Let it make a database password, and save that somewhere safe.
3. Pick the region closest to the gym and leave the other options as they are. Click **Create new project** and wait until it is ready.
4. In the left menu, open **SQL Editor**.
5. Open [`supabase/migrations/001_schema.sql`](supabase/migrations/001_schema.sql) here on GitHub, press the copy button, paste it into the editor, and click **Run**. If it shows a warning first, confirm that you want to run it: the file turns on its own protection at the end. It should say "Success. No rows returned".
6. Do the same with [`supabase/migrations/002_storage.sql`](supabase/migrations/002_storage.sql), then [`supabase/migrations/003_open_joining.sql`](supabase/migrations/003_open_joining.sql).
7. Clear the editor, paste this, change the email, and click **Run**. The email must be the Google account you will sign in with. That account becomes the owner.

   ```sql
   update gym set owner_email = 'you@gmail.com' where only_row;
   ```

8. Open **Project Settings**, then **API Keys**. Copy the **Publishable key**, which starts with `sb_publishable_`, into [`.env.production`](.env.production). Never copy a secret key anywhere.
9. Open **Project Settings**, then **Data API**. Copy the **Project URL**, which ends in `.supabase.co`, into the same file.

## 2. Turn on Google sign-in

1. In Supabase, open **Authentication**, then **Sign In / Providers**, then **Google**. Copy the **Callback URL** and leave this tab open.
2. In a new tab, go to [console.cloud.google.com](https://console.cloud.google.com) and make a new project called `Backspace`.
3. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) and click **Get started**. App name: `Backspace spray wall`. Audience: **External**. Finish the form.
4. Open [Clients](https://console.cloud.google.com/auth/clients), click **Create client**, and choose **Web application**.
5. Under **Authorized redirect URIs**, add the Callback URL from Supabase. Click **Create**.
6. Copy the **Client ID** and **Client secret** into the Supabase tab. Turn the provider on and click **Save**.
7. Still in Supabase's list of providers, open **Email**, turn it off, and save. The site only uses Google.
8. Back in Google, open [Branding](https://console.cloud.google.com/auth/branding). With your GitHub name in lower case, fill in these and save. Leave the logo out: adding one means a review by Google.
   - Application home page: `https://YOUR-GITHUB-NAME.github.io/backspace-spray-wall/`
   - Application privacy policy link: `https://YOUR-GITHUB-NAME.github.io/backspace-spray-wall/privacy.html`
   - Authorized domains: `YOUR-GITHUB-NAME.github.io`
9. Open [Audience](https://console.cloud.google.com/auth/audience) and click **Publish app**. Without this, only people you add by hand can sign in.

## 3. Tell Supabase where the site lives

1. Your site's address will be `https://YOUR-GITHUB-NAME.github.io/backspace-spray-wall/`, all lower case, with the slash at the end.
2. In Supabase, open **Authentication**, then **URL Configuration**.
3. Put that address in **Site URL**, and add it under **Redirect URLs** as well. Save.

## 4. Put the site online

GitHub hosts sites for free only from public repositories. Making this one public shows the code, the brand images and the handwriting font. It does not show accounts, climbs or sends.

1. On this repository, open **Settings**, then **General**. At the very bottom, change the visibility to **Public**.
2. Open **Settings**, then **Pages**. Under **Source**, choose **GitHub Actions**.
3. Open the **Actions** tab, choose **Test and publish**, and click **Run workflow**. When both steps have a green tick, the site is up.

## 5. Put the wall up

1. Open your site and tap **Join**. Sign in with the Google account from step 1. Pick a name and a doodle.
2. Tap **Me**, then **Wall settings**.
3. Tap **Load a wall file** and choose your wall file, if you have one. Otherwise tap **Add a new wall**, on a computer if you can.
4. Check the holds, then tap **Put this wall up**.
5. Download the QR code from the same page, print it, and stick it by the wall.

## Looking after it

- **Before every reset**, open Wall settings and tap **Download backup**.
- **If the site can't load the wall** after a quiet spell, open Supabase. If the project says it is paused, click **Restore**. Nothing is lost.
- **If you don't see Wall settings on your own page**, the email in step 1 didn't match your Google account. Run this in the SQL Editor with the right email, then reload the site:

  ```sql
  update profiles set is_owner = true where id = (select id from auth.users where email = 'you@gmail.com');
  ```

- **GitHub pauses scheduled jobs** in a repository with no changes for 60 days and emails you about it. That job is what keeps the database awake, so click the link in the email to turn it back on.
