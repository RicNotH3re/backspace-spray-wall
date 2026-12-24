# Backspace spray wall: design

23 December 2026. Approved by the owner.

Mockups: kept by the owner.

Lines marked **(my call)** are choices I made to fill a gap. Change any of them.

## What it is and why

A website for the Backspace spray wall. Climbers open a link on their phone, see the climbs, set new ones and log their sends. It belongs to the gym, looks like Backspace, and has no paywall. Stokt and Crux need payment to unlock their full features.

It works when:

- you can tell which holds are in a climb at a glance, from your phone, standing in front of the wall
- a climber can go from scanning the QR code to logging a send without installing an app
- after a reset, you can have the new wall ready the same day without help

It has failed if it is hard to read, slow in the gym, or needs you to pay to keep it running.

## Who can do what

| | Anyone with the link | Climber with an account | You (owner) |
|---|---|---|---|
| Look at climbs, walls and profiles | Yes | Yes | Yes |
| Set climbs, log tries and sends, vote on grades | | Yes | Yes |
| Draw a hold the AI missed | | Yes | Yes |
| Edit or delete their own climbs | | Yes | Yes |
| Edit or delete anyone's climbs | | | Yes |
| Add, archive or delete walls, fix holds | | | Yes |
| Change the gym code, remove a climber | | | Yes |

**Joining:** sign in with Google, type the gym code once, pick a name and a Backspace doodle. Only the name and doodle are shown. The Google name, photo and email stay hidden.

## The screens

**Climbs.** The current wall's climbs, newest first. Each row has a small picture of the climb on the wall, its name, setter, number of sends and grade. Filter by all, not sent, sent, and grade range. A link at the bottom opens old walls. The blue star button starts a new climb.

**A climb.** The wall photo in colour, dimmed, zoomed to fit the climb, with the climb's holds bright and ringed. Pinch to zoom out to the whole wall. Below it: the colour key, name, setter, date, foot rule, sends, grade and the setter's note if there is one (such as "Gaston catch"). At the bottom: a tries counter and a "Sent it" button.

**Set a climb.** Pick a colour, tap holds, tap again to remove. "Draw a missing hold" lets you trace one with a finger. Then name, grade, foot rule and an optional note. "Put it up" or "Keep as a draft". Drafts are visible only to the setter.

**Me, and other climbers' profiles.** Doodle, name, sends, flashes, hardest grade, a chart of sends by grade, recent logs and climbs set. No leaderboard.

**Wall settings (owner only).** Add a wall, fix holds, archive, the gym code, the QR code picture to print, and "Download backup".

## How holds are marked

| Colour | Means |
|---|---|
| Green | Start, 1 or 2 holds |
| Blue | Hands and feet |
| Purple | Feet only |
| Red | Top, 1 or 2 holds |

- There are no words on the photo, so nothing covers a hold.
- The ring goes around the hold, never over it.
- Each colour has a thin black edge so it shows up on red, yellow and purple holds.
- The exact shades passed a colour-blindness check: green `#2fd048`, blue `#2a7dff`, purple `#dc8cff`, red `#ff3b3b`.
- The key sits under the photo, not on it.
- **Start and top can each be one hold or two.** One hold means both hands match on it. Two holds means one hand on each. The setting screen says this while you pick them.
- **A climb can't go up without a start and a top.** In the old app, one climb shows no finish, and two climbs label the big red hold at the top "Start".
- When a small hold is bolted onto a big one, tapping picks the small one. Tapping the bare part picks the big one.

Foot rules: feet follow hands (the default), any feet, or campus.

## Logging and grades

- The counter adds tries for today. "Sent it" asks how many tries it took, how hard it felt, and for stars out of five.
- A first-ever log sent in one try is a flash.
- Only people who sent it can vote on the grade. The grade shown is the one with the most votes. The setter's grade counts as one vote and wins a tie. **(my call)**
- Once someone else has logged a climb, its setter can't change its holds or delete it. They can still edit the name and note. You can do both. **(my call)** This stops someone's send from pointing at a different climb.

## Adding a wall after a reset

1. Upload one straight-on photo and crop it to the wall.
2. The AI finds the holds and outlines them, on your own device.
3. Fix it up: tap a missed hold to outline it, draw one by hand, reshape one, or delete a wrong one.
4. Publish. The old wall is archived with its photo and climbs. People can still look at it, and its sends stay in everyone's history, but nothing new can be set or logged on it.

Until you publish, everyone keeps using the old wall. On a live wall you can still reshape holds or add new ones. A hold that is part of a climb can't be deleted.

**What to expect from the AI, tested on your photo:** it found about 54 of the 69 holds marked across your 8 current climbs. Most misses were wood rails and volumes. One tap outlined nearly all of the misses. Two tiny holds needed drawing by hand. Finding and outlining everything took two and a half to three and a half minutes in a browser on a computer with no graphics chip. I have not tested it on a phone, so plan to add walls from a computer.

## Bringing over your 8 climbs

They go in with the same names, grades, foot rule and date, set by you. The one with no finish gets two top holds, one hand on each. The two that label their top hold "Start" get that hold as the top. The two sends logged in the old app don't come over, because the screenshots don't show who sent them.

## Look and words

- Look A from the mockups: black background, white text, Backspace Blue for buttons and the star.
- Headlines and climb names use the brand's handwriting font. It has no numbers, so numbers use Covered By Your Grace, a free handwriting font close to it. Everything else is Poppins.
- Messages use the brand voice: "Ugly send", "Aite", "OK climb hard". Buttons and errors stay plain so nobody has to guess.
- Corners are rounded: 20px on big buttons and boxes, 16px on small ones and photos.
- Made for phones first. It also works on a computer.

## How it is built

**Picked:** a website with no server of its own, plus Supabase for accounts, climbs and photos. The site is hosted free on GitHub Pages.

| Option | Good | Not so good |
|---|---|---|
| **Website plus Supabase (picked)** | Free at your size, little to look after, looks exactly how you want | Free limits, listed below |
| Adapt shelldandy/spraywall, an open-source app | Many features already there | Needs a server running all the time, which usually costs money each month. Heavy for one wall |
| Use Boardsesh | Free and ready now | Not your site or your brand. You chose to build your own |

- **Cost:** $0. Supabase's free plan gives 500 MB of data, 1 GB of photos and 5 GB of downloads a month. A wall photo is about 1 MB.
- **Pausing:** the free plan pauses a project after a week with no activity. A small scheduled check keeps it awake. If it still pauses, you restart it from Supabase and nothing is lost.
- **Backups:** the free plan has none, so "Download backup" saves everything to a file. Do it before each reset. **(my call)**
- **Public code:** the hold detection model's licence requires it. Accounts and logs are never in the public code. Secret keys are not either.
- **Rules are enforced by the database,** not just hidden in the screens, so nobody can get around them.

## Not in the first version

Likes, saved lists, comments, notifications, leaderboards, beta videos, LEDs, mirrored climbs, more than one gym, app store apps, and logging with no signal.

## Left to the builder

Exact screen spacing, how data is laid out, the scheduled check, and how pictures are sized, as long as everything above holds.

## Before it goes live

- Check the handwriting font may be used on a website. The file has no licence information.
- Climb names are public to anyone with the link, including friends' names and swearing. Rename any you don't want public.
- Try it at the wall on an iPhone and an Android phone.

## What I will need from you

1. A GitHub account, to hold the code and the site.
2. A free Supabase account.
3. A Google sign-in key. I will give you the steps.
