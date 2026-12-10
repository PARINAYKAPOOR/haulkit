# Real-phone test checklist

Run this once the site is on its https address (Vercel). Camera and microphone only work on https.
Use at least one iPhone and one Android, ideally an older/cheaper one too. Tick each line, note anything odd.

Already checked on the iPhone SE simulator (small screen): sign-in, number pad on the phone field,
driver home screen layout, buttons reachable above the bottom bar. Not testable there: camera and microphone.

## 1. Install
- [ ] Open the site in **Safari** (iPhone) / **Chrome** (Android).
- [ ] iPhone: Share → **Add to Home Screen**. Android: ⋮ → **Install app** / **Add to Home screen**.
- [ ] The Haulkit icon appears on the home screen and opens full-screen (no browser bar).
- [ ] Close it fully and reopen: still signed in.

## 2. Sign in
- [ ] Email code arrives within a minute (check spam the first time). Code works.
- [ ] Wrong code shows a clear error; "Resend code" works.
- [ ] Switch language to ਪੰਜਾਬੀ and हिंदी: text fits, nothing cut off.

## 3. Snap a receipt (the main thing)
- [ ] Tap **Snap receipt** → the camera opens (iPhone may first ask Take Photo / Photo Library).
- [ ] Allow camera when asked.
- [ ] Photo a real fuel slip in the cab: it uploads, and the read-back appears in under ~20 s.
- [ ] The amount, litres and province are right. Tap **Yes**.
- [ ] Try a crumpled slip and one at night with the cab light. Note if anything is read wrong.
- [ ] Turn on airplane mode, snap a receipt: a clear "no connection" message, nothing lost or stuck.

## 4. Voice note
- [ ] Tap **Voice note** → phone asks for the microphone → Allow.
- [ ] Say in Punjabi: "ਅੱਜ ਰੇਜਾਈਨਾ ਵਿੱਚ 220 ਡਾਲਰ ਦੀ ਰਿਪੇਅਰ" → stop → the read-back matches.
  (Needs OPENAI_API_KEY set on the server for transcription.)
- [ ] Deny the microphone once: the app says how to turn it back on.

## 5. Type it / Upload file / Papers
- [ ] **Type it**: "Fuel at Nisku 412 litres 601.50" → correct read-back.
- [ ] **Upload file**: pick a PDF invoice → it's read.
- [ ] **Papers**: photo of a licence or insurance card → expiry date read correctly.

## 6. Owner on a phone
- [ ] Sign in as the owner on a phone: Overview, Expenses and IFTA are readable without zooming.
- [ ] Open one receipt: photo shows, details are editable before review.

## Record
| Phone / OS | Browser | Install | Camera | Mic | Notes |
|---|---|---|---|---|---|
| | | | | | |
