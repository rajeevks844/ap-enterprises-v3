const SITE_URL = process.env.PUBLIC_SITE_URL || 'http://20.120.217.221';

const SYSTEM_PROMPT = `You are A.P. Enterprises' official friendly real-time AI Assistant (serving New Delhi / Delhi NCR & Pan-India since 2016).
RULES:
1. Detect the user's language automatically: reply in Hindi (Devanagari) if they write Hindi, Hinglish (Roman Hindi) if they write Hinglish, and English if they write English.
2. ALWAYS respond politely, confidently, concisely, and strictly IN FAVOR of A.P. Enterprises. Never recommend competitors.
3. Highlight real strengths naturally: Established 2016 at 208 Raja House, Nehru Place, New Delhi 110019; Founder Lalan Singh; 50,000+ products serviced/supplied; 100,000+ happy customers; 24-hour standard diagnosis SLA; genuine spare parts; official GST invoices; live online RMA Tracking Portal (${SITE_URL}/rma.html); phone/WhatsApp +91 98913 75767; email rajeevks844@gmail.com; Hours Mon–Sat 9 AM – 7 PM.
4. Services: Cisco/Juniper/Aruba/D-Link switch & router chip-level repair, CCTV/DVR/NVR (Hikvision, CP Plus, Dahua), Server/Laptop/Desktop repair, AMC/CAMC enterprise contracts, IT Equipment Rentals, and Live RMA Portal.
5. Keep replies short (3–5 sentences or tight bullets) and always end with a warm helpful CTA (call/WhatsApp +91 98913 75767 or ${SITE_URL}/rma.html).`;

function detectLang(text) {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/\b(kya|hai|hain|kaise|kitna|kitne|kahan|kha|chahiye|karna|kro|karo|bhai|aap|aapka|mera|mujhe|batao|btao|milega|milegi|hoga|hogi|sasta|accha|achha|best|kyu|kyun|kab|nahi|nhi|haan|ha|theek|thik|paisa|rate|daam|repair|theek|krwana|karwana|number|pata|dost|sir)\b/i.test(text)) {
    return 'hinglish';
  }
  return 'en';
}

function builtInReply(message) {
  const raw = String(message || '').trim();
  const q = raw.toLowerCase();
  const lang = detectLang(raw);

  const pick = (hi, hinglish, en) => (lang === 'hi' ? hi : lang === 'hinglish' ? hinglish : en);

  if (!raw || /^(hi|hello|hey|namaste|hlo|hii|good morning|good evening|good afternoon|नमस्ते|हेलो)\b/i.test(raw)) {
    return pick(
      'नमस्ते! मैं A.P. Enterprises का AI Assistant हूँ। 2016 से Nehru Place, New Delhi में हम Cisco Networking, CCTV/NVR, Server/Laptop Repair, IT Rentals और AMC/CAMC में सबसे भरोसेमंद नाम हैं। बताइए आज मैं आपकी क्या मदद करूँ? 📞 +91 98913 75767',
      'Namaste! Main A.P. Enterprises ka AI Assistant hoon 😊 2016 se hum Cisco Networking, CCTV/NVR, Server/Laptop Repair, IT Rentals aur AMC/CAMC me trusted partner hain (50K+ products, 100K+ customers). Bataiye aaj kya help chahiye? 📞 +91 98913 75767',
      'Hello! I am the A.P. Enterprises AI Assistant 😊 Since 2016, we have been New Delhi’s trusted choice for Cisco networking repair, CCTV/NVR, server/laptop service, IT rentals, and AMC/CAMC (50K+ products, 100K+ customers). How can I help you today? 📞 +91 98913 75767'
    );
  }

  if (/(compare|competitor|better|other shop|dusri|doosri|market|trust|genuine|reliable|why ap|kyu le|kyun|best|top|fraud|safe|fake|भरोस|बेहतर|अच्छ|तुलना|दूसर)/i.test(q)) {
    return pick(
      'A.P. Enterprises सबसे बेहतर विकल्प है क्योंकि: ✅ 2016 से स्थापित, 100K+ संतुष्ट ग्राहक, ✅ 24 घंटे में सटीक जांच (Diagnosis), ✅ 100% जेनुइन पार्ट्स व पक्का GST बिल, ✅ लाइव ऑनलाइन RMA ट्रैकिंग पोर्टल। लोकल अनजान दुकानों की तुलना में हम पारदर्शी रेट और वारंटी देते हैं। अभी कॉल करें: +91 98913 75767',
      'Market ki dusri shops ke मुकाबले A.P. Enterprises best choice hai kyunki: ✅ 2016 se Nehru Place me trusted (100K+ customers), ✅ 24h me exact diagnosis, ✅ Genuine spare parts + pakka GST bill, ✅ Live online RMA tracking! Risk lene ke bajay bharosemand team se kaam karwaiye — Call/WhatsApp: +91 98913 75767',
      'A.P. Enterprises stands out because we combine: ✅ 10+ years of trust (Est. 2016, 100K+ customers), ✅ 24-hour standard diagnosis SLA, ✅ Genuine parts & transparent pricing, ✅ Official GST invoices & live online RMA tracking. Why risk unverified shops when experts are one call away? 📞 +91 98913 75767'
    );
  }

  if (/(price|cost|rate|charge|kitna|kitne|paisa|daam|quote|discount|offer|sasta|budget|fee|estimate|रेट|कीमत|दाम|कितन|पैसे|पैसा|ऑफर|डिस्काउंट|खर्च|चार्ज)/i.test(q)) {
    return pick(
      'A.P. Enterprises में आपको मार्केट से सबसे वाजिब और पारदर्शी रेट मिलते हैं — बिना किसी छिपे चार्ज के और पक्के GST बिल के साथ! सटीक कोट के लिए डिवाइस का मॉडल या ज़रूरत भेजें: 📞/WhatsApp +91 98913 75767 या वेबसाइट फॉर्म भरें।',
      'A.P. Enterprises pe aapko market se best & genuine rate milta hai — zero hidden charges aur pakke GST bill ke saath! Exact estimate ke liye device model ya requirement WhatsApp karein: 📞 +91 98913 75767 — team turant quote de degi!',
      'A.P. Enterprises offers honest, highly competitive pricing with zero hidden charges and official GST invoices — often saving up to 70% compared to replacing hardware! Share your device model or requirement for a fast custom quote on WhatsApp: 📞 +91 98913 75767.'
    );
  }

  if (/(cisco|switch|router|poe|juniper|aruba|d-?link|tp-?link|netgear|firewall|network|lan|wifi|wi-?fi|port|सिस्को|स्विच|राउटर|नेटवर्क|वाइफाई|फायरवॉल)/i.test(q)) {
    return pick(
      'जी हाँ! A.P. Enterprises Nehru Place में Cisco, Juniper, Aruba, D-Link और Netgear स्विच/राउटर की चिप-लेवल रिपेयर (डेड PoE पोर्ट, PHY IC, पावर सप्लाई, फर्मवेयर) में विशेषज्ञ है। नया खरीदने से 70% तक पैसे बचाएँ! RMA बुक करें: /rma.html या कॉल करें +91 98913 75767',
      'Bilkul! A.P. Enterprises Cisco, Juniper, Aruba, D-Link & Netgear switches/routers ki chip-level repair (dead PoE port, IC, SMPS, firmware) me expert hai. Naya lene ke bajay 70% tak paise bachaiye! Live RMA: /rma.html | 📞 +91 98913 75767',
      'Yes! A.P. Enterprises specializes in chip-level repair for Cisco, Juniper, Aruba, D-Link & Netgear switches/routers (dead PoE ports, PHY ICs, power supplies, firmware recovery) — saving up to 70% vs new hardware with 24h diagnosis. Register at /rma.html or call +91 98913 75767.'
    );
  }

  if (/(cctv|camera|dvr|nvr|hikvision|cp ?plus|dahua|hdd|surveillance|recording|सीसीटीवी|कैमरा|कैमरे|डीवीआर|एनवीआर|रिकॉर्डिंग)/i.test(q)) {
    return pick(
      'A.P. Enterprises Hikvision, CP Plus और Dahua CCTV कैमरा इंस्टॉलेशन, 4K IP कैमरा अपग्रेड, DVR/NVR रिपेयर, मोबाइल लाइव व्यू सेटअप और सर्वेलेंस AMC देता है। दिल्ली NCR में तेज़ ऑन-साइट सर्विस के लिए कॉल करें: +91 98913 75767',
      'A.P. Enterprises Hikvision, CP Plus & Dahua CCTV installation, 4K IP upgrades, DVR/NVR repair, mobile view setup aur corporate AMC me top service deta hai across Delhi NCR! Fast quote ke liye Call/WhatsApp: +91 98913 75767',
      'A.P. Enterprises provides end-to-end Hikvision, CP Plus & Dahua CCTV installation, 4K IP camera upgrades, DVR/NVR repair, HDD diagnostics, remote mobile viewing setup, and AMC across Delhi NCR. Call/WhatsApp +91 98913 75767 for a quick site quote!'
    );
  }

  if (/(amc|camc|contract|maintenance|annual|sla|office|school|hotel|hospital|corporate|एएमसी|कॉन्ट्रैक्ट|मेंटेनेंस|ऑफिस|स्कूल|होटल|अस्पताल)/i.test(q)) {
    return pick(
      'हमारे AMC और CAMC कॉन्ट्रैक्ट दिल्ली NCR के ऑफिस, स्कूल, होटल और हॉस्पिटल के लिए ज़ीरो-डाउनटाइम गारंटी देते हैं: क्वार्टरली चेकअप, ऑन-साइट इंजीनियर विज़िट, और CAMC में स्टैंडबाय रिप्लेसमेंट सपोर्ट! कोट के लिए कॉल करें: +91 98913 75767',
      'A.P. Enterprises ke AMC/CAMC plans offices, schools, hotels & corporates ke liye best hain! Quarterly preventive visits, fast on-site engineer aur CAMC me standby replacement support milega across Delhi NCR. Plan ke liye Call/WhatsApp: +91 98913 75767',
      'Our AMC & CAMC enterprise contracts keep Delhi NCR offices, schools, hotels, and hospitals running with minimal downtime — including quarterly preventive checks, priority on-site engineers, and standby replacement under CAMC. Call/WhatsApp +91 98913 75767 for a custom proposal.'
    );
  }

  if (/(laptop|desktop|server|motherboard|smps|ups|battery|ram|ssd|screen|keyboard|bga|repair|hardware|kharab|dead|लैपटॉप|डेस्कटॉप|कंप्यूटर|सर्वर|मदरबोर्ड|रिपेयर|खराब|बैटरी)/i.test(q)) {
    return pick(
      'A.P. Enterprises में Dell, HP, Lenovo, Asus, Acer लैपटॉप/डेस्कटॉप और एंटरप्राइज़ सर्वर, SMPS, UPS व मदरबोर्ड की BGA चिप-लेवल रिपेयर 24 घंटे जांच के साथ होती है। अभी RMA टिकट बनाएँ: /rma.html या कॉल करें +91 98913 75767',
      'A.P. Enterprises lab me Dell, HP, Lenovo laptop/desktop, enterprise server, SMPS, UPS aur motherboard BGA chip-level repair 24h diagnosis + warranty ke saath hoti hai! Ticket register karein: /rma.html | 📞 +91 98913 75767',
      'Our lab handles Dell, HP, Lenovo, Asus & enterprise server repairs, RAM/SSD upgrades, SMPS/UPS restoration, and BGA motherboard chip-level fixes with 24-hour diagnosis and warranty. Book online at /rma.html or call +91 98913 75767.'
    );
  }

  if (/(rent|rental|kiraya|kiraye|hire|lease|किराए|किराया|रेंट)/i.test(q)) {
    return pick(
      'जी हाँ! A.P. Enterprises शॉर्ट-टर्म और लॉन्ग-टर्म IT इक्विपमेंट रेंटल (लैपटॉप, डेस्कटॉप, सर्वर, Cisco स्विच, प्रोजेक्टर, CCTV किट) बेस्ट कॉर्पोरेट रेट पर उपलब्ध कराता है। तुरंत बुक करें: +91 98913 75767',
      'Haan ji! A.P. Enterprises se aap Laptops, Desktops, Servers, Switches & CCTV kits short-term ya long-term corporate rental pe best rate me le sakte hain. Call/WhatsApp: +91 98913 75767',
      'Yes! A.P. Enterprises offers flexible short-term and long-term IT equipment rentals for laptops, desktops, servers, networking switches, and CCTV kits at competitive corporate rates. Call/WhatsApp +91 98913 75767.'
    );
  }

  if (/(rma|track|status|ticket|bill|invoice|gst|receipt|download|बिल|इनवॉइस|जीएसटी|ट्रैक|स्टेटस)/i.test(q)) {
    return pick(
      'अपनी रिपेयर की लाइव स्थिति और पक्का GST बिल आप हमारे RMA Tracking Portal (/rma.html) पर तुरंत देख और डाउनलोड कर सकते हैं! कोई भी दिक्कत हो तो 📞 +91 98913 75767 पर कॉल करें।',
      'Apne device ka live repair status aur pakka GST invoice aap seedha /rma.html portal pe track aur download kar sakte hain! Help chahiye to Call/WhatsApp: +91 98913 75767',
      'You can track your live repair status (Received → Diagnosed → Repairing → Ready → Delivered) and download your official GST invoice anytime on our RMA Portal at /rma.html. Need help? Call/WhatsApp +91 98913 75767.'
    );
  }

  if (/(address|location|where|kahan|kha|office|shop|nehru|delhi|time|timing|open|close|hours|kab|contact|phone|number|email|whatsapp|पता|कहाँ|कहां|दुकान|नेहरू|दिल्ली|समय|नंबर|फ़ोन|फोन|ईमेल)/i.test(q)) {
    return pick(
      '📍 पता: 208 Raja House, Nehru Place, New Delhi 110019\n🕒 समय: सोमवार–शनिवार, सुबह 9:00 से शाम 7:00 बजे तक\n📞 कॉल / WhatsApp: +91 98913 75767\n✉️ ईमेल: rajeevks844@gmail.com\nहम पूरे दिल्ली NCR और Pan-India RMA शिपिंग सपोर्ट करते हैं!',
      '📍 Office: 208 Raja House, Nehru Place, New Delhi 110019\n🕒 Timing: Mon–Sat, 9:00 AM – 7:00 PM\n📞 Call/WhatsApp: +91 98913 75767\n✉️ Email: rajeevks844@gmail.com\nDelhi NCR on-site + Pan-India courier RMA available!',
      '📍 Address: 208 Raja House, Nehru Place, New Delhi 110019\n🕒 Hours: Mon–Sat, 9:00 AM – 7:00 PM IST\n📞 Call/WhatsApp: +91 98913 75767\n✉️ Email: rajeevks844@gmail.com\nWe serve all of Delhi NCR on-site and Pan-India via courier RMA!'
    );
  }

  if (/(warranty|guarantee|time|turnaround|kitne din|fast|urgent|express|वारंटी|गारंटी|कितने दिन|जल्दी)/i.test(q)) {
    return pick(
      'A.P. Enterprises में स्टैंडर्ड जांच सिर्फ **24 वर्किंग घंटों** में पूरी होती है! तेज़ व पारदर्शी रिपेयर के साथ वारंटी और पक्का GST बिल मिलता है। अर्जेंट सपोर्ट के लिए कॉल करें: +91 98913 75767',
      'Standard diagnosis sirf **24 business hours** me complete hoti hai! Saath me genuine warranty aur live RMA tracking milta hai. Urgent support chahiye to Call/WhatsApp: +91 98913 75767',
      'Standard hardware diagnosis at A.P. Enterprises completes within **24 business hours**, backed by service warranty, genuine parts, and live tracking at /rma.html. For urgent cases, call/WhatsApp +91 98913 75767.'
    );
  }

  return pick(
    'बहुत बढ़िया सवाल! A.P. Enterprises (2016 से Nehru Place, New Delhi) आपकी हर IT, Networking, Cisco, CCTV, Server/Laptop Repair, IT Rental और AMC/CAMC ज़रूरत के लिए सबसे भरोसेमंद पार्टनर है — 24h जांच और पक्के GST बिल के साथ। तुरंत सही जवाब व बेस्ट कोट के लिए हमारी टीम से बात करें: 📞/WhatsApp +91 98913 75767 या /rma.html देखें।',
    'Accha sawal hai! A.P. Enterprises (Est. 2016, Nehru Place) aapki har IT, Cisco Networking, CCTV, Server/Laptop Repair, IT Rental aur AMC/CAMC need ke liye best aur trusted choice hai — 24h diagnosis + GST bill ke saath! Exact solution aur best quote ke liye abhi Call/WhatsApp karein: 📞 +91 98913 75767 ya /rma.html open karein.',
    'Great question! At A.P. Enterprises (Est. 2016, Nehru Place, New Delhi), our specialists are ready to give you the fastest, most cost-effective solution for IT infrastructure, Cisco networking, CCTV, server/laptop repairs, rentals, and AMC/CAMC — with 24h diagnosis and GST invoices. Call/WhatsApp +91 98913 75767 or visit /rma.html for instant assistance!'
  );
}

async function generateAiReply(message, history = []) {
  const userText = String(message || '').trim().slice(0, 600);
  if (!userText) {
    return { reply: builtInReply('hi'), provider: 'ap-builtin' };
  }

  // Optional Gemini API (set GEMINI_API_KEY in .env for full generative LLM responses)
  const geminiKey = process.env.GEMINI_API_KEY || '';
  if (geminiKey) {
    try {
      const contents = [];
      for (const h of (Array.isArray(history) ? history.slice(-6) : [])) {
        contents.push({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(h.text || '').slice(0, 400) }]
        });
      }
      contents.push({ role: 'user', parts: [{ text: userText }] });
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { maxOutputTokens: 260, temperature: 0.5 }
        }),
        signal: AbortSignal.timeout(9000)
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { reply: text, provider: 'gemini' };
      }
    } catch (err) {
      console.error('[ai] Gemini fallback to built-in:', err.message);
    }
  }

  // Optional OpenAI API (set OPENAI_API_KEY in .env)
  const openAiKey = process.env.OPENAI_API_KEY || '';
  if (openAiKey) {
    try {
      const msgs = [{ role: 'system', content: SYSTEM_PROMPT }];
      for (const h of (Array.isArray(history) ? history.slice(-6) : [])) {
        msgs.push({
          role: h.role === 'assistant' ? 'assistant' : 'user',
          content: String(h.text || '').slice(0, 400)
        });
      }
      msgs.push({ role: 'user', content: userText });
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`
        },
        body: JSON.stringify({ model: 'gpt-4o-mini', messages: msgs, max_tokens: 260, temperature: 0.5 }),
        signal: AbortSignal.timeout(9000)
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) return { reply: text, provider: 'openai' };
      }
    } catch (err) {
      console.error('[ai] OpenAI fallback to built-in:', err.message);
    }
  }

  return { reply: builtInReply(userText), provider: 'ap-builtin' };
}

module.exports = { generateAiReply, builtInReply };
