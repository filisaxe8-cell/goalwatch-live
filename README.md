# GoalWatch Live

ሓቀኛ ቀጥታ ጸወታታት ዝከታተል፣ ዕድል ጎል ዘሰልዕ፣ ዘጠንቅቕ ዌብሳይት። / Real live football goal-chance tracker.

## 1. ብኮምፒተርኩም ምስራሕ (Run locally)
1. Node.js 18+ ጫኑ (https://nodejs.org)
2. ኣብዚ ፎልደር ተርሚናል ከፍትዎ፦
   - Demo (ብዘይ key):  `node server.js`
   - ሓቀኛ ዳታ:        `API_KEY=your_key node server.js`   (Windows PowerShell: `$env:API_KEY="your_key"; node server.js`)
3. ኣብ ብራውዘር ክፈቱ: http://localhost:3000

## 2. API key ምርካብ
https://dashboard.api-football.com ኣብ ምዝገባ (ነጻ ዕቅዲ ኣሎ). እታ ነጻ ዕቅዲ ንመዓልቲ 100 ጥሪታት ጥራይ እያ፣ ስለዚ
`POLL_SECONDS=900` ተጠቐሙ. ንሓቀኛ ቀጥታ (ኣብ ነፍሲ ወከፍ ደቒቕ) ዝተኸፍለ ዕቅዲ የድልዩ.
ሰርቨር ዳታ ሓደ ግዜ ጥራይ ሓቲቱ ንኹሎም ተጠቀምቲ ይካፈል፣ ስለዚ ዝኾነ ሰብ ከይከፈተ ጥሪ ኣይወሰድን.

## 3. ኣብ ኢንተርኔት ምቕማጥ (Deploy, free options)
- https://render.com : New → Web Service → ፎልደር ናብ GitHub ኣቕብሉ → Build: (ባዶ) → Start: `node server.js`
  → Environment: `API_KEY`, `POLL_SECONDS`, `STATS_TOP`
- ወይ Railway / Fly.io: ተመሳሳሊ ስጉምቲ.

## Settings (Environment variables)
| ስም | ትርጉም | Default |
|---|---|---|
| API_KEY | API-Football key (ባዶ = demo) | - |
| POLL_SECONDS | ዝርዝር ቀጥታ ጸወታታት ምሕዳስ | 60 |
| STATS_TOP | ንመጀመርታ N ጸወታታት ሾት/ኮርነር ይውስድ (ነፍሲ ወከፍ 1 ጥሪ) | 0 |

## ብዛዕባ ግምት
ዕድል ጎል heuristic እዩ (ደቒቕ፣ ጎላት፣ ቀይሕ ካርድ፣ ሾት/ኮርነር): ቀረባ ግምት እምበር መረጋገጺ ኣይኮነን.
ንውርርድ (betting) እዚ ኣይትወከሉ.
