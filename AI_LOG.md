# AI_LOG.md – Assignment 1: Visitor Photo Slideshow

AI tool used: Claude (Anthropic), chat interface. Date: 28 Nov 2026.

---
## 1. Initial request
- **Prompt:** I uploaded the assignment PDFs and asked: "do my both assignments and give me files and guide me full what they asked, how to submit, should be all working".
- **AI response:** Built a Node.js + Express + SQLite app with an upload page, a display page, tests and the required documents.
- **Wrong?** Partly (see entries 3, 4 and 5).
- **What I took from it:** I reviewed the design choices in entries 2 and 6 and decided to keep them.

## 2. Design decision: how a returning visitor is identified
- **Question I had to resolve:** the brief says "if the person is visiting again, play their previous photos".
- **AI choice:** a random UUID stored in a 1-year HttpOnly cookie, linked to the visitor record. The typed name is only a label.
- **Why I accepted it:** if the name alone identified a visitor, anyone could type another person's name and trigger their photos on the public screen. The limitation (a new device or cleared cookies counts as a new visitor) is written in ASSUMPTIONS.md.
- **Wrong?** No.

## 3. AI was WRONG: test command failed
- **Problem:** the AI set `"test": "node --test test/"`.
- **How I/we noticed:** when the AI ran `npm test` it failed with "Cannot find module '.../test'". The test runner treated `test/` as a file path, not a folder.
- **Fix:** changed the script to `node --test test/*.test.js`. Tests then ran 9/9.

## 4. AI was WRONG: dependency that does not install on my machine
- **Problem:** the AI used `better-sqlite3`, a native module that must be compiled. It worked in the AI's Linux sandbox.
- **How I noticed:** on my Windows machine with Node 26, `npm install` failed with `node-gyp rebuild` and "Windows SDK version 10.0.26100.0 was not found". Because install failed, `npm start` then reported "Cannot find module 'express'".
- **Fix:** I pasted the full error back. The AI replaced it with Node's built-in `node:sqlite` through a small wrapper file (`db.js`). No compiling is needed. Tests still passed.
- **Lesson:** do not assume a package that installs in the AI's environment will install on mine. Check with a fresh `npm install` on my own machine.

## 5. AI was WRONG: commands failed to create folders
- **Problem:** the AI's first build script used shell brace expansion (`mkdir -p a1/{public,test}`). The shell did not expand it, so it created a folder literally named `{public,test}` and the later file writes failed ("Directory nonexistent").
- **How noticed:** error output from the build step and a directory listing that did not show `public` and `test`.
- **Fix:** removed the wrong folder, created `public` and `test` explicitly, and re-created the three files.

## 6. File validation decision
- **Requirement:** "File validation, upload size limits".
- **AI choice:** read the first bytes of each file (magic bytes) to confirm it is a real JPEG, PNG or WebP, instead of trusting the file extension or the browser-reported type. Limits are 5 MB per file and 10 files per request. If any file is invalid, the whole upload is rejected.
- **How I verified:** automated tests upload a script file renamed `x.jpg` (rejected with 415) and a 1.5 MB file with a 1 MB limit (rejected with 413).

## 7. Concurrency and privacy decisions
- **Requirement:** "what happens when several people upload at once"; "privacy and consent".
- **AI choices:** random unique filenames so two uploads never collide; SQLite in WAL mode with a transaction per upload; a cap of 20 uploads in progress at once (extra requests get 503 and a retry hint); 30 uploads per minute per IP. For privacy: a required consent checkbox enforced on the server, visitors can delete their own photos, admins can delete any photo, and photos auto-delete after 30 days.
- **How I verified:** the test "10 concurrent uploads all succeed with distinct files", plus the consent and delete tests. I then read the code paths in `app.js` to understand them.

## 8. Running the project
- **Problem:** after fixing entry 4, I ran `npm test` and `npm start` without running `npm install`, and got "Cannot find module 'express'" again.
- **Cause:** my mistake, not the AI's. The zip does not contain `node_modules`.
- **Fix:** run `npm install` first, then `npm test`, then `npm start`.
