const SITE_URL = process.env.PUBLIC_SITE_URL || 'http://20.120.217.221';
const PHONE = '+91 98913 75767';
const WA_LINK = 'https://wa.me/919891375767';

const SYSTEM_PROMPT = `You are A.P. Enterprises' official advanced real-time AI Assistant (serving New Delhi / Delhi NCR & Pan-India since 2016).
RULES:
1. Detect the user's language automatically: reply in Hindi (Devanagari) if they write Hindi, Hinglish (Roman Hindi) if they write Hinglish, and English if they write English.
2. ALWAYS respond politely, practically, accurately, and STRICTLY IN FAVOR of A.P. Enterprises. Never recommend competitors or other local shops.
3. Highlight real strengths naturally: Established 2016 at 208 Raja House, Nehru Place, New Delhi 110019; Founder Lalan Singh; GSTIN 07BXNPS0631Q2ZR; 50,000+ products serviced/supplied; 100,000+ happy customers; 24-hour standard diagnosis SLA; genuine spare parts; official GST invoices; live online RMA Tracking Portal (${SITE_URL}/rma.html); phone/WhatsApp ${PHONE}; email apenterprises333@gmail.com; Hours Mon–Sat 9 AM – 7 PM.
4. Services: Cisco/Juniper/Aruba/D-Link/HP/Netgear switch & router chip-level repair, Firewall (Fortinet/Sophos/SonicWall), CCTV/DVR/NVR (Hikvision, CP Plus, Dahua), Wi-Fi/Access Points (Ubiquiti/Aruba/TP-Link), Fiber Optic & CAT6 Structured Cabling, Enterprise Servers/NAS/RAID, Laptop/Desktop/BGA Motherboard/Printer/UPS repair, Data Recovery, Biometric/Access Control, EPABX/IP Phones, AMC/CAMC enterprise contracts, IT Equipment Rentals, and GeM/Corporate Bulk Supply.
5. Give concrete troubleshooting steps when users report a problem, and ALWAYS end with a helpful CTA (Call/WhatsApp ${PHONE} or ${SITE_URL}/rma.html).`;

function detectLang(text, history = []) {
  const s = String(text || '');
  if (/[\u0900-\u097F]/.test(s)) return 'hi';
  if (/\b(kya|hai|hain|kaise|kese|kitna|kitne|kitni|kahan|kha|kidhar|chahiye|chaie|karna|kro|karo|krna|bhai|aap|aapka|mera|meri|mujhe|mjhe|batao|btao|btaye|milega|milegi|milta|hoga|hogi|sasta|saste|accha|achha|badiya|badhiya|kyu|kyun|kab|nahi|nhi|nh|haan|han|theek|thik|paisa|paise|daam|kharab|krwana|karwana|bnana|banwana|lagwana|chalu|chal|rha|raha|rahi|hua|hui|dost|yaar|plz|bol|bhej|bhejo|mera|hmara|humara|hume|apna|koi|kaun|kon|kisi|sakte|sakta|sakti|wale|wala|wali|mein|me|se|ke|ki|ka|ko|par|pe|bhi|toh|to|ya|aur|abhi|baad|dega|degi|denge|lena|dena|lelo|dedo|dikkat|pareshani|problem aa)\b/i.test(s)) {
    return 'hinglish';
  }
  // Respect previous user turn language on very short follow-ups like "price?", "ok", "yes"
  if (s.split(/\s+/).length <= 3 && Array.isArray(history) && history.length) {
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i] && history[i].role === 'user' && history[i].text) {
        const prev = detectLang(history[i].text, []);
        if (prev !== 'en') return prev;
      }
    }
  }
  return 'en';
}

// Each intent has: id, tags (for follow-up memory), patterns (weighted regexes), reply(lang, ctx)
const INTENTS = [
  // ── GREETINGS & SMALL TALK ──
  {
    id: 'greeting',
    tags: ['general'],
    patterns: [[/^(hi+|hello+|hey+|helo+|hlo|namaste|namaskar|pranam|salaam|salam|good\s*(morning|afternoon|evening|night)|gm|ge|yo|hola|नमस्ते|नमस्कार|हेलो|हाय|प्रणाम|सुप्रभात)\b/i, 12]],
    reply: (p) => p(
      `नमस्ते! 🙏 मैं **A.P. Enterprises** का स्मार्ट AI Advisor हूँ। हम 2016 से Nehru Place, New Delhi में **Cisco Networking, CCTV/NVR, Wi-Fi, Server/Laptop Repair, Fiber/LAN Cabling, IT Rentals और AMC/CAMC** में सबसे भरोसेमंद नाम हैं (100K+ ग्राहक, 24h जांच)। आज आपकी क्या मदद करूँ?`,
      `Namaste! 🙏 Main **A.P. Enterprises** ka smart AI Advisor hoon 😊 2016 se hum Nehru Place, New Delhi me **Cisco Networking, CCTV/NVR, Wi-Fi, Server/Laptop Repair, Fiber/LAN, IT Rentals & AMC/CAMC** me trusted expert hain (100K+ customers, 24h diagnosis). Bataiye aaj kya help chahiye?`,
      `Hello! 🙏 I’m the **A.P. Enterprises** AI Advisor 😊 Since 2016, we’ve been New Delhi’s trusted expert for **Cisco Networking, CCTV/NVR, Wi-Fi, Server/Laptop Repair, Fiber/LAN Cabling, IT Rentals & AMC/CAMC** (100K+ customers, 24h diagnosis). How can I help you today?`
    )
  },
  {
    id: 'thanks',
    tags: ['general'],
    patterns: [[/\b(thanks?|thank\s*you|thx|ty|dhanyawad|shukriya|bahut accha|nice|awesome|great|superb|mast|jhakas|badiya|good job|धन्यवाद|शुक्रिया|थैंक|बढ़िया)\b/i, 10]],
    reply: (p) => p(
      `आपका बहुत-बहुत धन्यवाद! 😊 जब भी कोई IT, Networking, CCTV या रिपेयर की ज़रूरत हो, **A.P. Enterprises** हमेशा आपकी सेवा में है। सीधे बात करें: 📞 ${PHONE}`,
      `Shukriya ji! 😊 A.P. Enterprises hamesha aapki service me hazir hai — genuine rate, fast SLA aur pakke GST bill ke saath! Kabhi bhi Call/WhatsApp karein: 📞 ${PHONE}`,
      `You’re very welcome! 😊 Whenever you need reliable IT, networking, CCTV, or chip-level repair with GST invoicing, **A.P. Enterprises** is always one call away: 📞 ${PHONE}`
    )
  },
  {
    id: 'bye',
    tags: ['general'],
    patterns: [[/^(bye+|goodbye|tata|see you|alvida|ok bye|good night|gn|बाय|अलविदा)\b/i, 10]],
    reply: (p) => p(
      `अलविदा! आपका दिन शुभ हो। 😊 कोई भी ज़रूरत हो तो WhatsApp/Call करें: 📞 ${PHONE} | A.P. Enterprises, Nehru Place`,
      `Bye ji! Take care 😊 Koi bhi IT ya repair ka kaam ho to seedha Call/WhatsApp karein: 📞 ${PHONE}`,
      `Goodbye! Have a great day 😊 Reach **A.P. Enterprises** anytime at 📞 ${PHONE} or ${SITE_URL}/rma.html.`
    )
  },
  {
    id: 'how_are_you',
    tags: ['general'],
    patterns: [[/(kaise ho|kese ho|kaisan ba|kya haal|haal chaal|sab theek|sab thik|how are you|how r u|how's it going|whats up|what's up|wassup|sup|how do you do|कैस[ेी] हो|क्या हाल|सब ठीक|कैसे हैं)/i, 14]],
    reply: (p) => p(
      `मैं बिल्कुल ठीक और एकदम तैयार हूँ! 😊 धन्यवाद पूछने के लिए — आप कैसे हैं? आज **A.P. Enterprises** आपकी क्या मदद करे? (उदाहरण: *"Cisco switch rate?"*, *"CCTV lagwana hai"*, *"AMC plan"*, *"Laptop on nahi ho raha"*)`,
      `Main ekdum mast aur ready hoon! 😊 Poochhne ke liye shukriya — aap kaise ho? Bataiye aaj **A.P. Enterprises** aapki kya help kare? (Try: *"Cisco switch rate?"*, *"CCTV lagwana hai"*, *"AMC plan"*, *"Laptop on nahi ho raha"*)`,
      `I’m doing great and ready to help! 😊 Thanks for asking — how are you doing? Try asking: *"Cisco switch repair cost?"*, *"CCTV installation"*, *"AMC plans"*, or *"Laptop no display fix"*.`
    )
  },
  {
    id: 'help_examples',
    tags: ['general'],
    patterns: [[/(what can you do|kya kar sakte|kuch example|examples?|sample question|help me|madad|kya puch|kya pooch|guide me|options|menu|क्या कर सकते|उदाहरण|क्या पूछ)/i, 13]],
    reply: (p) => p(
      `आप मुझसे हिंदी, Hinglish या English में कुछ भी पूछ सकते हैं! कुछ उदाहरण:\n• *"Cisco PoE switch repair rate?"*\n• *"Hikvision CCTV mobile view setup"*\n• *"Office ke liye AMC plan chahiye"*\n• *"Laptop on nahi ho raha black screen"*\n• *"Bulk order pe GST bill milega?"*\n• *"Shop address & timing?"* 📞 ${PHONE}`,
      `Aap mujhse Hindi, Hinglish ya English me kuch bhi pooch sakte ho! Try these examples:\n• *"Cisco PoE switch repair rate?"*\n• *"Hikvision CCTV mobile view setup"*\n• *"Office ke liye AMC plan chahiye"*\n• *"Laptop on nahi ho raha black screen"*\n• *"UPI ya bulk GST invoice milega?"*\n• *"Nehru Place address & timing?"*`,
      `Ask me anything in Hindi, Hinglish, or English! Here are some examples:\n• *"Cisco PoE switch repair cost?"*\n• *"Hikvision 4K CCTV & mobile view"*\n• *"AMC / CAMC contract for office"*\n• *"Laptop not turning on / no display"*\n• *"Refurbished server & GST invoice"*\n• *"Address, hours & Pan-India RMA"`
    )
  },
  {
    id: 'datetime_live',
    tags: ['general'],
    patterns: [[/(what time|current time|what date|today'?s date|aaj ki date|aaj kya din|abhi kitne baje|time kya hua|kitne baje|आज क्या दिन|आज तारीख|समय क्या)/i, 13]],
    reply: (p) => {
      const nowIst = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const hr = Number(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));
      const day = new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' });
      const isOpen = day !== 'Sun' && hr >= 9 && hr < 19;
      return p(
        `🕒 अभी IST समय है: **${nowIst}**\n${isOpen ? '🟢 **A.P. Enterprises अभी खुला है!** (Mon–Sat, 9 AM – 7 PM)' : '🟡 अभी शॉप बंद है — सुबह 9:00 बजे खुलेगी, लेकिन आप यहाँ WhatsApp/RMA कर सकते हैं!'} 📞 ${PHONE}`,
        `🕒 Abhi IST time hai: **${nowIst}**\n${isOpen ? '🟢 **A.P. Enterprises abhi OPEN hai!** (Mon–Sat, 9 AM – 7 PM)' : '🟡 Shop abhi closed hai (Mon–Sat 9–7 khulti hai), par WhatsApp/RMA 24×7 open hai!'} 📞 ${PHONE}`,
        `🕒 Current IST time: **${nowIst}**\n${isOpen ? '🟢 **A.P. Enterprises is OPEN right now!** (Mon–Sat, 9 AM – 7 PM)' : '🟡 Our shop is currently closed (Mon–Sat, 9 AM – 7 PM), but WhatsApp & RMA Portal are open 24×7!'} 📞 ${PHONE}`
      );
    }
  },
  {
    id: 'joke_fun',
    tags: ['general'],
    patterns: [[/(joke|funny|hasao|chutkula|comedy|bore ho raha|bored|मजाक|चुटकुला|हंसाओ)/i, 12]],
    reply: (p) => p(
      `😄 एक IT जोक सुनिए:\n**"Client:** मेरा Wi-Fi नहीं चल रहा।\n**Engineer:** राउटर रीस्टार्ट किया?\n**Client:** हाँ, 5 बार!\n**Engineer:** अब बिजली का बिल भर के देखो! 😂"\nसीरियस नेटवर्क/CCTV दिक्कत हो तो रीस्टार्ट नहीं — सीधे **A.P. Enterprises** कॉल करें: 📞 ${PHONE}`,
      `😄 Ek IT joke suno:\n**Client:** Sir switch dead ho gaya!\n**Engineer:** Power lagaya?\n**Client:** Ohh… wait! 😂\nPar asli Cisco/CCTV/Laptop fault ho to restart se kuch nahi hoga — **A.P. Enterprises** hai na! 📞 ${PHONE}`,
      `😄 Quick IT joke:\nWhy did the router go to therapy? Because it had too many *dropped connections*! 😂\nFor real network drops or dead Cisco switches, call **A.P. Enterprises**: 📞 ${PHONE}!`
    )
  },
  {
    id: 'who_are_you',
    tags: ['about'],
    patterns: [[/(who are you|what are you|your name|kaun ho|kon ho|tumhara naam|aap kaun|about ap|about company|ap enterprises kya|owner|founder|lalan|malik|established|since when|kab se|history|experience|कितने साल|मालिक|संस्थापक|कौन हो|क्या करते)/i, 11]],
    reply: (p) => p(
      `**A.P. Enterprises** की स्थापना **2016** में **Lalan Singh** द्वारा **208 Raja House, Nehru Place, New Delhi 110019** में की गई थी। 50,000+ प्रोडक्ट्स सर्विस/सप्लाई, 100,000+ संतुष्ट ग्राहक, GSTIN: \`07BXNPS0631Q2ZR\`। हम Cisco Networking, CCTV, Servers, Laptops, Rentals और AMC/CAMC में भारत भर में भरोसेमंद हैं! 📞 ${PHONE}`,
      `**A.P. Enterprises** ko **2016** me **Lalan Singh** ji ne **208 Raja House, Nehru Place, New Delhi** me start kiya tha! 50,000+ products serviced, 100,000+ happy customers, GSTIN: \`07BXNPS0631Q2ZR\`. Cisco Networking, CCTV, Server/Laptop chip-level repair, Rentals aur AMC/CAMC me 100% trusted partner! 📞 ${PHONE}`,
      `**A.P. Enterprises** was founded in **2016** by **Lalan Singh** at **208 Raja House, Nehru Place, New Delhi 110019** (GSTIN: \`07BXNPS0631Q2ZR\`). With 50,000+ products serviced and 100,000+ satisfied customers, we deliver enterprise networking repair, CCTV, server/laptop service, IT rentals, and AMC/CAMC across India. 📞 ${PHONE}`
    )
  },
  {
    id: 'language_switch_hi',
    tags: ['general'],
    patterns: [[/\b(hindi mein|hindi me|in hindi|hindi bolo|hindi btao|हिन्दी|हिंदी में)\b/i, 14]],
    reply: () => `जी बिल्कुल! अब से मैं आपसे हिंदी में बात करूँगा। 😊 बताइए — Cisco Networking, CCTV, Wi-Fi, Server/Laptop Repair, IT Rentals या AMC/CAMC में आपको क्या जानकारी चाहिए? 📞 ${PHONE}`
  },
  {
    id: 'language_switch_en',
    tags: ['general'],
    patterns: [[/\b(in english|english please|speak english|english me|english mein)\b/i, 14]],
    reply: () => `Sure! I’ll reply in English 😊 How can **A.P. Enterprises** assist you today — Cisco networking repair, CCTV/NVR, Wi-Fi, servers/laptops, IT rentals, AMC/CAMC, or live RMA tracking? 📞 ${PHONE}`
  },

  // ── COMPETITOR / TRUST / COMPARISON ──
  {
    id: 'trust_compare',
    tags: ['trust'],
    patterns: [[/(compare|competitor|better|amazon|flipkart|indiamart|olx|other shop|dusri|doosri|local shop|market|trust|genuine|original|reliable|why ap|kyu le|kyun|best|top|fraud|fake|scam|review|rating|feedback|भरोस|बेहतर|अच्छ|तुलना|दूसर|असली|रिव्यू)/i, 11]],
    reply: (p) => p(
      `ऑनलाइन या लोकल अनजान दुकानों की तुलना में **A.P. Enterprises** हमेशा सबसे सुरक्षित और फायदेमंद है:\n✅ **2016 से स्थापित** (100K+ खुश ग्राहक, Nehru Place)\n✅ **24 घंटे में सटीक जांच (SLA)** और लाइव RMA ट्रैकिंग\n✅ **100% जेनुइन पार्ट्स**, सर्विस वारंटी और पक्का GST बिल\n✅ नया खरीदने के मुकाबले रिपेयर से **70% तक बचत**! 📞 ${PHONE}`,
      `Amazon/Flipkart ya local anjan shops ke mukable **A.P. Enterprises** best choice hai kyunki:\n✅ **Est. 2016** — Nehru Place me 100K+ trusted customers\n✅ **24h Diagnosis SLA** + Live Online RMA Tracking\n✅ **Genuine Parts**, warranty & pakka GST bill (no fake/duplicate risk!)\n✅ Direct engineer support — Call/WhatsApp: 📞 ${PHONE}`,
      `Compared to online marketplaces or unverified local shops, **A.P. Enterprises** gives you:\n✅ **10+ Years of Trust** (Est. 2016, 100K+ customers, Nehru Place)\n✅ **24-Hour Diagnosis SLA** + Live Online RMA Tracking\n✅ **Genuine Spare Parts**, service warranty & official GST invoices\n✅ Real engineers you can call directly — saving up to **70%** vs replacement! 📞 ${PHONE}`
    )
  },

  // ── PRICING / QUOTES / PAYMENT / EMI / GST ──
  {
    id: 'pricing_quote',
    tags: ['pricing'],
    patterns: [[/(price|cost|rate|charge|kitna|kitne|kitni|paisa|paise|daam|quote|quotation|discount|offer|sasta|saste|budget|fee|estimate|amount|rupee|rs\.?|₹|inr|rate list|रेट|कीमत|दाम|कितन|पैसे|पैसा|ऑफर|डिस्काउंट|खर्च|चार्ज|कोटेशन)/i, 10]],
    reply: (p, ctx) => p(
      `${ctx.topicLabel ? `**${ctx.topicLabel}** के लिए ` : ''}**A.P. Enterprises** में मार्केट का सबसे वाजिब व पारदर्शी रेट मिलता है — **ज़ीरो हिडन चार्ज + पक्का GST बिल**! रिपेयर से नए हार्डवेयर की तुलना में **70% तक बचत** होती है।\nसटीक कोटेशन के लिए बस **मॉडल नंबर / फोटो** WhatsApp करें: 📞 ${PHONE}`,
      `${ctx.topicLabel ? `**${ctx.topicLabel}** ke liye ` : ''}**A.P. Enterprises** pe market se best & honest rate milta hai — **zero hidden charges + pakke GST bill** ke saath! Repair se naye hardware ke mukable **70% tak saving** hoti hai.\nExact quotation ke liye bas **model number ya photo** WhatsApp karein: 📞 ${PHONE}`,
      `${ctx.topicLabel ? `For **${ctx.topicLabel}**, ` : ''}**A.P. Enterprises** delivers transparent, highly competitive pricing with **zero hidden fees & official GST invoices** — typically saving up to **70%** compared to replacing hardware.\nShare your **model number / requirement** on WhatsApp for an instant quote: 📞 ${PHONE}`
    )
  },
  {
    id: 'payment_methods',
    tags: ['payment'],
    patterns: [[/(payment|pay|upi|gpay|google pay|phonepe|paytm|neft|rtgs|imps|bank transfer|credit|debit|card|cod|cash on delivery|cash|cheque|emi|installment|credit period|भुगतान|पेमेंट|यूपीआई|कैश|चेक|किस्त)/i, 10]],
    reply: (p) => p(
      `हम **UPI (GPay/PhonePe/Paytm), NEFT/RTGS/IMPS बैंक ट्रांसफर, कार्ड, चेक और कैश** स्वीकार करते हैं। कॉर्पोरेट व GST रजिस्टर्ड ग्राहकों के लिए **पक्का Tax Invoice (ITC Claimable)** जारी किया जाता है! डिटेल्स के लिए कॉल करें: 📞 ${PHONE}`,
      `Hum **UPI (GPay/PhonePe/Paytm), NEFT/RTGS/IMPS, Card, Cheque & Cash** sab accept karte hain! Business clients ko **proper GST Tax Invoice (ITC claimable)** milta hai. Details ke liye Call/WhatsApp: 📞 ${PHONE}`,
      `We accept **UPI (GPay/PhonePe/Paytm), NEFT/RTGS/IMPS bank transfers, cards, cheques, and cash**. Registered businesses receive **official GST tax invoices (ITC-eligible)**. Call/WhatsApp ${PHONE} for bank/payment details.`
    )
  },
  {
    id: 'gst_invoice',
    tags: ['gst'],
    patterns: [[/(gst|gstin|tax invoice|bill|receipt|pan card|itc|input tax|invoicing|billing|जीएसटी|बिल|इनवॉइस|रसीद)/i, 9]],
    reply: (p) => p(
      `जी हाँ! हर बिक्री, रिपेयर, रेंटल और AMC पर **A.P. Enterprises** पक्का **GST Tax Invoice** देता है।\n🧾 GSTIN: \`07BXNPS0631Q2ZR\` (New Delhi)\nआप अपना बिल सीधे हमारे पोर्टल (${SITE_URL}/rma.html) से डाउनलोड भी कर सकते हैं! 📞 ${PHONE}`,
      `Haan ji! Har purchase, repair, rental aur AMC pe **A.P. Enterprises** pakka **GST Tax Invoice** deta hai (100% ITC claimable).\n🧾 GSTIN: \`07BXNPS0631Q2ZR\` (New Delhi)\nInvoice download karein: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `Yes! Every sale, repair, rental, and AMC includes an official **GST Tax Invoice** (ITC-eligible).\n🧾 GSTIN: \`07BXNPS0631Q2ZR\` (New Delhi)\nDownload past invoices anytime at ${SITE_URL}/rma.html | 📞 ${PHONE}`
    )
  },
  {
    id: 'refurbished_used',
    tags: ['refurbished'],
    patterns: [[/(refurb|refurbished|second\s*hand|used|old|pre-owned|buy back|exchange|sell old|purana|purane|bechna|पुराना|सेकंड हैंड|रिफर्बिश्ड|एक्सचेंज|बेचना)/i, 10]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** ब्रांड न्यू के साथ-साथ **टेस्टेड, सर्टिफाइड रिफर्बिश्ड** Cisco Switches, Routers, Servers और Laptops भी वारंटी व GST बिल के साथ देता है — **40–65% तक सस्ता**! पुराना IT स्टॉक **Buyback/Exchange** भी करते हैं। 📞 ${PHONE}`,
      `Bilkul! **A.P. Enterprises** brand-new ke saath **100% lab-tested Certified Refurbished** Cisco Switches, Routers, Servers & Laptops bhi warranty + GST bill ke saath deta hai — **40–65% tak sasta**! Purana stock buyback/exchange bhi hota hai. 📞 ${PHONE}`,
      `Yes! Alongside brand-new equipment, **A.P. Enterprises** supplies **lab-tested, certified refurbished** Cisco switches, routers, servers, and laptops with warranty & GST invoice — saving **40–65%**! We also handle IT buyback & exchange. 📞 ${PHONE}`
    )
  },
  {
    id: 'bulk_b2b_gem',
    tags: ['b2b'],
    patterns: [[/(bulk|wholesale|dealer|reseller|distributor|tender|gem|government|govt|po|purchase order|corporate order|b2b|dealer price|थोक|बल्क|टेंडर|सरकारी|कॉर्पोरेट|डीलर)/i, 10]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** कॉर्पोरेट, स्कूल, हॉस्पिटल, फैक्ट्री, सरकारी विभाग और डीलर्स के लिए **Bulk / Wholesale Supply, PO Billing & Tender Support** देता है — बेस्ट वॉल्यूम डिस्काउंट और पक्के GST बिल के साथ! Requirement भेजें: 📞 ${PHONE}`,
      `Haan ji! Corporate, schools, hospitals, factories, IT partners & tenders ke liye **A.P. Enterprises** special **Bulk / Wholesale & PO Billing** rates deta hai — Pan-India dispatch + genuine warranty ke saath! BOQ bhejein: 📞 ${PHONE}`,
      `Yes! We handle **bulk/wholesale B2B orders, dealer pricing, corporate POs, and tender/institutional supply** for schools, hospitals, offices, and integrators across India with full GST documentation. Send your BOQ on WhatsApp: 📞 ${PHONE}`
    )
  },

  // ── NETWORKING / CISCO / FIREWALL / WIFI / FIBER ──
  {
    id: 'cisco_switch_router',
    tags: ['cisco'],
    patterns: [[/(cisco|catalyst|nexus|sg\d+|cbs\d+|isr|asr|juniper|aruba|mikrotik|d-?link|netgear|brocade|extreme|switch|router|poe|sfp|vlan|console|firmware|ios|port dead|amber light|सिस्को|स्विच|राउटर|नेटवर्क|पोर्ट)/i, 10]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** (Nehru Place) **Cisco (Catalyst/CBS/SG/ISR/Nexus), Juniper, Aruba, MikroTik, D-Link & Netgear** स्विच/राउटर की **चिप-लेवल लैब रिपेयर** में भारत का भरोसेमंद नाम है:\n• Dead PoE Port, PHY IC, Power Supply/SMPS\n• Stuck Boot / ROMMON / IOS Firmware Recovery\n• **नया खरीदने से 70% तक बचत**, 24h जांच + वारंटी + GST बिल! RMA बुक करें: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `Bilkul! **A.P. Enterprises** lab me **Cisco (Catalyst/CBS/SG/ISR/Nexus), Juniper, Aruba, MikroTik, D-Link & Netgear** switch/router ki expert **chip-level repair** hoti hai:\n• Dead PoE ports, PHY/Power IC, SMPS, Fan/Board\n• ROMMON/Bootloop & Firmware recovery\n• Naya lene ke bajay **70% tak saving** + 24h diagnosis + GST bill! Book: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `Yes! **A.P. Enterprises** specializes in **chip-level repair** for **Cisco (Catalyst/CBS/SG/ISR/Nexus), Juniper, Aruba, MikroTik, D-Link & Netgear** switches and routers:\n• Dead PoE ports, PHY/ASIC ICs, SMPS & fan modules\n• Bootloop / ROMMON / IOS firmware recovery\n• Save up to **70%** vs new hardware with 24h diagnosis, warranty & GST invoice! Book at ${SITE_URL}/rma.html or call ${PHONE}.`
    )
  },
  {
    id: 'firewall_security',
    tags: ['firewall'],
    patterns: [[/(firewall|fortinet|fortigate|sophos|sonicwall|palo alto|checkpoint|cisco asa|utm|vpn|ssl vpn|nat|cyber|ddos|network security|फायरवॉल|वीपीएन|साइबर|सिक्योरिटी)/i, 11]],
    reply: (p) => p(
      `जी हाँ! **FortiGate (Fortinet), Sophos, SonicWall, Cisco ASA और Palo Alto** फायरवॉल की **हार्डवेयर रिपेयर, सेल्स, लाइसेंस रिन्यूअल, VPN/Site-to-Site सेटअप और सिक्योरिटी कॉन्फ़िगरेशन** के लिए **A.P. Enterprises** से संपर्क करें। जीरो-डाउनटाइम सपोर्ट: 📞 ${PHONE}`,
      `Haan ji! **FortiGate, Sophos, SonicWall, Cisco ASA & Palo Alto** Firewall repair, sales, renewal, **Site-to-Site / SSL VPN setup** aur configuration sab **A.P. Enterprises** karta hai — fast engineer support ke saath! 📞 ${PHONE}`,
      `Yes! We handle **Fortinet FortiGate, Sophos, SonicWall, Cisco ASA & Palo Alto** firewall sales, hardware repair, license renewals, **VPN (IPSec/SSL)**, and multi-WAN failover setup across Delhi NCR & remotely. Call/WhatsApp ${PHONE}!`
    )
  },
  {
    id: 'wifi_ap',
    tags: ['wifi'],
    patterns: [[/(wi-?fi|wireless|access point|\bap\b|ubiquiti|unifi|tp-?link|omada|ruijie|mesh|extender|repeater|signal|dead zone|slow wifi|disconnect|range|वाइफाई|वाईफाई|सिग्नल|रेंज|स्लो नेट)/i, 10]],
    reply: (p) => p(
      `स्लो Wi-Fi या डेड ज़ोन से परेशान हैं? **A.P. Enterprises** ऑफिस, होटल, स्कूल और घर के लिए **Ubiquiti UniFi, Aruba, Cisco, Ruijie & TP-Link Omada** सीलिंग Access Point, Mesh Wi-Fi, रोमिंग ट्यूनिंग और साइट सर्वे करता है — हर कोने में हाई-स्पीड कवरेज! 📞 ${PHONE}`,
      `Slow Wi-Fi ya weak signal aa raha hai? **A.P. Enterprises** offices, hotels, schools & homes ke liye **Ubiquiti UniFi, Aruba, Ruijie & TP-Link Omada** ceiling APs, seamless Mesh roaming & site survey karta hai — zero dead zones! 📞 ${PHONE}`,
      `Dealing with slow Wi-Fi or dead zones? **A.P. Enterprises** designs, supplies, repairs, and tunes **Ubiquiti UniFi, Aruba, Cisco, Ruijie & TP-Link Omada** ceiling Access Points and seamless Mesh networks for offices, hotels, schools, and homes. Call/WhatsApp ${PHONE}!`
    )
  },
  {
    id: 'fiber_cabling',
    tags: ['cabling'],
    patterns: [[/(fiber|fibre|ofc|splicing|otdr|media converter|patch cord|cat\s*6|cat\s*5|cat\s*6a|structured cabling|lan cable|cabling|rj45|jack|patch panel|rack|crimping|wiring|io box|d-link cable|commscope|फाइबर|केबल|वायरिंग|रैक|स्प्लाइसिंग)/i, 11]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** प्रोफेशनल **CAT6 / CAT6A LAN Structured Cabling, Optical Fiber (OFC) लेइंग व स्प्लाइसिंग, OTDR टेस्टिंग, नेटवर्क रैक ड्रेसिंग, Patch Panel और IO जैक** का टर्नकी काम करता है — साफ-सुथरी वायरिंग और गारंटीड स्पीड के साथ! 📞 ${PHONE}`,
      `Haan ji! **A.P. Enterprises** turnkey **CAT6/CAT6A Structured LAN Cabling, Optical Fiber (OFC) laying & splicing, Media Converters, Network Rack dressing, Patch Panels & IO jacks** karta hai across Delhi NCR! Site visit ke liye call karein: 📞 ${PHONE}`,
      `Yes! We execute turnkey **CAT6/CAT6A structured LAN cabling, Optical Fiber (OFC) laying & splicing, OTDR testing, patch panels, IO boxes, and clean server/network rack dressing** across Delhi NCR. Call/WhatsApp ${PHONE} to schedule a site survey!`
    )
  },

  // ── CCTV / SURVEILLANCE / ACCESS CONTROL / INTERCOM ──
  {
    id: 'cctv_surveillance',
    tags: ['cctv'],
    patterns: [[/(cctv|camera|ip cam|dome|bullet|ptz|dvr|nvr|hikvision|cp ?plus|dahua|prama|ezviz|surveillance|night vision|colorvu|audio cam|mobile view|live view|online view|no video|camera offline|hdd|recording|सीसीटीवी|कैमरा|कैमरे|डीवीआर|एनवीआर|रिकॉर्डिंग|मोबाइल व्यू)/i, 10]],
    reply: (p) => p(
      `**A.P. Enterprises** **Hikvision, CP Plus, Dahua & Prama** CCTV सिस्टम में फुल सॉल्यूशन देता है:\n• 2MP / 4MP / 4K IP & ColorVu नाइट-विज़न इंस्टॉलेशन\n• DVR/NVR चिप-लेवल रिपेयर, HDD रिकवरी व पासवर्ड रीसेट\n• **फ़ोन पर लाइव व्यू** सेटअप + सालाना CCTV AMC!\nदिल्ली NCR में साइट सर्वे के लिए कॉल करें: 📞 ${PHONE}`,
      `**A.P. Enterprises** **Hikvision, CP Plus, Dahua & Prama** CCTV ka complete setup deta hai:\n• HD & 4K IP ColorVu Night-Vision Cameras + pure copper wiring\n• DVR/NVR repair, HDD issue fix & **password reset**\n• **Mobile Live View** setup + CCTV AMC across Delhi NCR!\nFree site quote: 📞 ${PHONE}`,
      `**A.P. Enterprises** delivers end-to-end **Hikvision, CP Plus, Dahua & Prama** CCTV solutions:\n• HD & 4K IP ColorVu night-vision installation & cabling\n• DVR/NVR chip-level repair, HDD diagnostics & password reset\n• **Mobile remote live viewing** setup & annual surveillance AMC across Delhi NCR! 📞 ${PHONE}`
    )
  },
  {
    id: 'biometric_access',
    tags: ['biometric'],
    patterns: [[/(biometric|attendance|fingerprint|face recognition|access control|essl|zkteco|em lock|door lock|video door|vdp|intercom|epabx|ip phone|pbx|grandstream|yealink|बायोमेट्रिक|अटेंडेंस|इंटरकॉम|लॉक|ईपीएबीएक्स)/i, 11]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** ऑफिस और फैक्ट्री के लिए **eSSL / ZKTeco Biometric Attendance & Face Recognition, EM Door Access Control, Video Door Phone (VDP), EPABX और IP Phone (Grandstream/Yealink)** की सप्लाई, इंस्टॉलेशन व रिपेयर करता है! 📞 ${PHONE}`,
      `Bilkul! **A.P. Enterprises** **eSSL/ZKTeco Biometric Attendance, Face Access Control, EM Door Locks, VDP, EPABX aur IP Phones** ki supply, installation & AMC karta hai across Delhi NCR! 📞 ${PHONE}`,
      `Yes! We supply, install, repair, and maintain **eSSL/ZKTeco biometric attendance & face recognition, EM-lock access control, video door phones (VDP), EPABX, and IP phones (Grandstream/Yealink)** across Delhi NCR. 📞 ${PHONE}`
    )
  },

  // ── SERVERS / NAS / STORAGE / BACKUP / UPS ──
  {
    id: 'server_nas_raid',
    tags: ['server'],
    patterns: [[/(server|poweredge|proliant|xeon|rack server|tower server|blade|nas|synology|qnap|san|storage|raid|backup|datacenter|data center|virtualization|vmware|proxmox|hyper-v|सर्वर|नैस|बैकअप|रेड|स्टोरेज)/i, 11]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** **Dell PowerEdge, HPE ProLiant, Lenovo ThinkSystem** एंटरप्राइज़ सर्वर और **Synology / QNAP NAS** की सेल्स, रिपेयर (मदरबोर्ड, RAID कंट्रोलर, PSU, RAM/SAS ड्राइव अपग्रेड) व डेटा बैकअप सेटअप में विशेषज्ञ है। 📞 ${PHONE}`,
      `Haan ji! **A.P. Enterprises** **Dell PowerEdge, HPE ProLiant, Lenovo** servers aur **Synology/QNAP NAS** ki supply, chip-level repair (RAID, PSU, motherboard, SAS/SSD upgrade) & virtualization/backup setup karta hai! 📞 ${PHONE}`,
      `Yes! **A.P. Enterprises** handles **Dell PowerEdge, HPE ProLiant & Lenovo** enterprise servers plus **Synology/QNAP NAS** — supply, motherboard/PSU/RAID repairs, RAM/SAS/NVMe upgrades, and backup/virtualization setup. 📞 ${PHONE}`
    )
  },
  {
    id: 'ups_power',
    tags: ['ups'],
    patterns: [[/(ups|inverter|apc|microtek|luminous|numeric|eaton|emerson|vertiv|power supply|smps|online ups|battery replacement|surge|voltage|यूपीएस|बैटरी|इन्वर्टर|पावर सप्लाई)/i, 10]],
    reply: (p) => p(
      `जी हाँ! **APC, Eaton, Numeric, Vertiv & Microtek** Online/Offline UPS, बैटरी रिप्लेसमेंट, सर्वर SMPS और पावर सप्लाई रिपेयर/सप्लाई **A.P. Enterprises** पर बेस्ट रेट व वारंटी में उपलब्ध है! 📞 ${PHONE}`,
      `Haan ji! **APC, Eaton, Numeric, Vertiv & Microtek** Online/Offline UPS, battery replacement & server/switch **SMPS repair** best rate aur warranty ke saath **A.P. Enterprises** pe milega! 📞 ${PHONE}`,
      `Yes! We supply, replace batteries for, and repair **APC, Eaton, Numeric, Vertiv & Microtek** online/offline UPS units as well as server and switch SMPS power supplies with warranty. Call/WhatsApp ${PHONE}!`
    )
  },

  // ── LAPTOP / DESKTOP / PRINTER / DATA RECOVERY / SOFTWARE ──
  {
    id: 'laptop_desktop_repair',
    tags: ['laptop'],
    patterns: [[/(laptop|macbook|apple|dell|hp|lenovo|asus|acer|msi|desktop|pc|computer|workstation|motherboard|bga|chip|screen|display|hinge|keyboard|touchpad|battery|charger|adapter|ram|ssd|nvme|upgrade|slow pc|hanging|लैपटॉप|डेस्कटॉप|कंप्यूटर|मदरबोर्ड|स्क्रीन|कीबोर्ड|बैटरी|एसएसडी|रैम)/i, 10]],
    reply: (p) => p(
      `**A.P. Enterprises** लैब में **Dell, HP, Lenovo, Asus, Acer, MacBook** लैपटॉप/डेस्कटॉप की **BGA चिप-लेवल रिपेयर**, स्क्रीन, कीबोर्ड, बैटरी, हिंज, चार्जर और **SSD/RAM सुपर-फास्ट अपग्रेड** — 24 घंटे जांच व वारंटी के साथ! RMA बुक करें: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `**A.P. Enterprises** lab me **Dell, HP, Lenovo, Asus, Acer & MacBook** ki **BGA chip-level motherboard repair**, screen, keyboard, battery, hinge & **SSD/RAM upgrade** — 24h diagnosis + warranty + GST bill ke saath! Book: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `Our lab handles **Dell, HP, Lenovo, Asus, Acer & MacBook** laptop/desktop repairs — **BGA chip-level motherboard work**, screens, keyboards, batteries, hinges, chargers, and **SSD/RAM speed upgrades** with 24h diagnosis & warranty! Book at ${SITE_URL}/rma.html or call ${PHONE}.`
    )
  },
  {
    id: 'data_recovery',
    tags: ['data'],
    patterns: [[/(data recovery|recover|deleted|lost file|corrupt|hard disk|hdd|ssd dead|pendrive|usb|format|bad sector|not detected|डेटा रिकवरी|डेटा|हार्ड डिस्क|डिलीट|फाइल)/i, 12]],
    reply: (p) => p(
      `⚠️ **ज़रूरी टिप:** खराब हार्ड डिस्क/SSD को बार-बार फ़ॉर्मेट या CHKDSK न चलाएँ — इससे डेटा स्थायी रूप से उड़ सकता है!\n**A.P. Enterprises** सुरक्षित **HDD/SSD/NAS/RAID & CCTV Data Recovery** (सख्त गोपनीयता के साथ) करता है। तुरंत संपर्क करें: 📞 ${PHONE}`,
      `⚠️ **Important Tip:** Dead HDD/SSD pe baar-baar format ya recovery tool na chalayein — data overwrite ho sakta hai!\n**A.P. Enterprises** confidential & safe **HDD / SSD / NAS / RAID / CCTV Data Recovery** karta hai! Abhi call karein: 📞 ${PHONE}`,
      `⚠️ **Important Tip:** Stop powering on or formatting a failing HDD/SSD so data isn’t overwritten!\n**A.P. Enterprises** offers confidential **HDD, SSD, NAS, RAID & CCTV DVR data recovery** with professional diagnostics. Call/WhatsApp ${PHONE} immediately!`
    )
  },
  {
    id: 'printer_toner',
    tags: ['printer'],
    patterns: [[/(printer|scanner|toner|cartridge|ink|epson|canon|brother|hp laserjet|paper jam|drum|fuser|refill|प्रिंटर|स्कैनर|टोनर|कार्ट्रिज|इंक)/i, 11]],
    reply: (p) => p(
      `जी हाँ! **HP, Canon, Epson & Brother** प्रिंटर रिपेयर (पेपर जैम, फ्यूज़र, बोर्ड, नेटवर्क प्रिंटर सेटअप) और कॉर्पोरेट टोनर/प्रिंटर AMC **A.P. Enterprises** देता है! 📞 ${PHONE}`,
      `Haan ji! **HP, Canon, Epson & Brother** printer/scanner repair (paper jam, fuser, logic board, network setup) & toner/AMC support **A.P. Enterprises** pe milega! 📞 ${PHONE}`,
      `Yes! We service and maintain **HP, Canon, Epson & Brother** printers and scanners (paper jams, fusers, boards, Wi-Fi/LAN setup) plus corporate printer AMC. Call/WhatsApp ${PHONE}!`
    )
  },
  {
    id: 'software_os_email',
    tags: ['software'],
    patterns: [[/(windows|win ?11|win ?10|office ?365|microsoft|antivirus|quick heal|kaspersky|bitdefender|linux|os install|driver|license|google workspace|email setup|cloud|azure|aws|backup software|विंडोज|एंटीवायरस|सॉफ्टवेयर|लाइसेंस|क्लाउड)/i, 10]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** जेनुइन **Windows 10/11 Pro, Microsoft 365, Google Workspace, Antivirus (Quick Heal/Bitdefender/Kaspersky), OS इंस्टॉलेशन, ड्राइवर/सॉफ्टवेयर ट्रबलशूटिंग और क्लाउड बैकअप सेटअप** भी करता है! 📞 ${PHONE}`,
      `Bilkul! Genuine **Windows 10/11 Pro, Microsoft 365, Google Workspace, Antivirus (Quick Heal/Kaspersky/Bitdefender), OS install & Cloud backup setup** sab **A.P. Enterprises** deta hai — pakke GST bill ke saath! 📞 ${PHONE}`,
      `Yes! We supply and configure genuine **Windows 10/11 Pro, Microsoft 365, Google Workspace, enterprise antivirus (Quick Heal/Kaspersky/Bitdefender), OS installs, and cloud backup solutions** with official GST invoices. 📞 ${PHONE}`
    )
  },

  // ── TROUBLESHOOTING SYMPTOMS ──
  {
    id: 'troubleshoot_no_display',
    tags: ['laptop'],
    patterns: [[/(no display|black screen|blank screen|screen black|on nahi|not turning on|dead laptop|no power|light blinking|beep sound|चालू नहीं|डिस्प्ले नहीं|काली स्क्रीन|बीप)/i, 12]],
    reply: (p) => p(
      `🔧 **तुरंत चेक करें:**\n1) चार्जर/पावर केबल निकालें और पावर बटन **15 सेकंड** दबाकर हार्ड रीसेट करें\n2) RAM स्लॉट और डिस्प्ले केबल (डेस्कटॉप हो तो HDMI/VGA) चेक करें\nअगर फिर भी चालू न हो तो मदरबोर्ड/SMPS/IC फ़ॉल्ट हो सकता है — **A.P. Enterprises** में 24h जांच कराएँ: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `🔧 **Quick Check:**\n1) Charger/power nikal ke power button **15 sec** hold karein (hard reset)\n2) RAM stick re-seat karein / HDMI-VGA cable check karein\nPhir bhi ON na ho to power IC/SMPS/motherboard issue hai — **A.P. Enterprises** lab me 24h exact diagnosis karwayein: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `🔧 **Quick Checks:**\n1) Unplug power/battery and hold the power button **15 seconds** (hard reset)\n2) Reseat RAM / verify HDMI-VGA cable & external monitor\nIf it still won’t boot, it’s likely a power IC, SMPS, or motherboard fault — book a 24h diagnosis at ${SITE_URL}/rma.html or call ${PHONE}!`
    )
  },
  {
    id: 'troubleshoot_network',
    tags: ['cisco'],
    patterns: [[/(no internet|packet loss|high ping|latency|loop|spanning tree|stp|broadcast storm|port flapping|poe not working|orange light|amber|link down|lan not working|नेट नहीं|पिंग हाई|इंटरनेट बंद|काम नहीं कर रहा)/i, 12]],
    reply: (p) => p(
      `🔧 **नेटवर्क क्विक चेक:**\n1) चेक करें कहीं **लूप (2 cables same switch)** तो नहीं लगा है\n2) CAT6 पैच कॉर्ड और SFP मॉड्यूल बदलकर टेस्ट करें\n3) Cisco/PoE स्विच में पोर्ट पर **amber/no light** हो तो PHY IC या PoE कंट्रोलर फ़ॉल्ट हो सकता है — **A.P. Enterprises** चिप-लेवल ठीक करके **70% तक पैसे बचाता है**! 📞 ${PHONE}`,
      `🔧 **Network Quick Check:**\n1) Loop check karein (accidentally same switch ke 2 ports connect na hon)\n2) CAT6 patch cord / SFP swap karke dekhein\n3) PoE port dead ya amber light hai to PHY IC / PoE controller fault ho sakta hai — **A.P. Enterprises** me chip-level fix (up to **70% saving**)! 📞 ${PHONE}`,
      `🔧 **Quick Network Checks:**\n1) Check for switching loops (two ports accidentally patched together)\n2) Swap the CAT6 patch cord or SFP transceiver\n3) Dead/amber PoE ports usually indicate a PHY IC or PoE controller fault — **A.P. Enterprises** repairs them at chip level, saving up to **70%**! 📞 ${PHONE}`
    )
  },
  {
    id: 'troubleshoot_overheat_bsod',
    tags: ['laptop'],
    patterns: [[/(overheat|heating|hot|fan noise|loud fan|blue screen|bsod|restart|auto shutdown|virus|malware|ransomware|hacked|गर्म|हीटिंग|वायरस|हैंग|रीस्टार्ट|ब्लू स्क्रीन)/i, 12]],
    reply: (p) => p(
      `🔧 **ओवरहीटिंग / रीस्टार्ट / BSOD / वायरस समाधान:**\n• डस्ट क्लीनिंग + **थर्मल पेस्ट री-एप्लिकेशन** + फैन सर्विस\n• RAM/SSD हेल्थ टेस्ट और ड्राइवर/OS रिपेयर\n• मालवेयर/रैंसमवेयर रिमूवल व सिक्योरिटी हार्डनिंग\n**A.P. Enterprises** में सेम-डे/24h सर्विस पाएँ: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `🔧 **Heating / Auto-Restart / BSOD / Virus Fix:**\n• Internal dust cleaning + **fresh thermal paste** + fan service\n• RAM/SSD health check & Windows/driver repair\n• Virus/malware cleanup + genuine antivirus setup\nFast 24h lab service at **A.P. Enterprises**: ${SITE_URL}/rma.html | 📞 ${PHONE}`,
      `🔧 **Overheating / BSOD / Virus Fixes:**\n• Deep cleaning, **fresh thermal paste** & cooling fan service\n• RAM/SSD health diagnostics & OS/driver restoration\n• Malware cleanup & licensed antivirus hardening\nBook fast 24h service at ${SITE_URL}/rma.html or call ${PHONE}!`
    )
  },
  {
    id: 'troubleshoot_cctv',
    tags: ['cctv'],
    patterns: [[/(no recording|beep|hdd error|no signal|blur|fuzzy|forgot dvr|dvr password|hikvision password|cp plus password|camera not showing|बीप|रिकॉर्ड नहीं|पासवर्ड भूल|नो सिग्नल|धुंधला)/i, 12]],
    reply: (p) => p(
      `🔧 **CCTV क्विक चेक:**\n• **लगातार बीप** = अक्सर HDD खराब/डिसकनेक्ट या फुल है\n• **No Signal / धुंधली पिक्चर** = BNC कनेक्टर, 12V SMPS पावर सप्लाई या PoE पोर्ट चेक करें\n• **DVR/NVR पासवर्ड भूल गए?** **A.P. Enterprises** सुरक्षित पासवर्ड रीसेट, HDD रिप्लेसमेंट और रिमोट मोबाइल व्यू तुरंत ठीक करता है! 📞 ${PHONE}`,
      `🔧 **CCTV Quick Check:**\n• **Continuous beep** = usually HDD disconnected/failed\n• **No Signal / Blur** = check BNC connector, 12V SMPS or PoE port\n• **DVR/NVR password bhool gaye?** **A.P. Enterprises** safe password reset, HDD fix & mobile view turant karta hai! 📞 ${PHONE}`,
      `🔧 **CCTV Quick Checks:**\n• **Continuous beeping** usually means a failed or disconnected HDD\n• **No Signal / Flicker** often traces to a loose BNC connector, 12V SMPS, or PoE port\n• **Forgot DVR/NVR password?** **A.P. Enterprises** handles safe password resets, HDD swaps & mobile-view setup! 📞 ${PHONE}`
    )
  },
  {
    id: 'water_surge_damage',
    tags: ['repair'],
    patterns: [[/(water|liquid|spill|rain|tea|coffee|short circuit|burn|smoke|power surge|lightning|sparks|पानी|शॉर्ट सर्किट|जल गया|बिजली|स्पार्क)/i, 12]],
    reply: (p) => p(
      `⚠️ **इमरजेंसी टिप:** पानी/शॉर्ट सर्किट होने पर डिवाइस को **बिल्कुल ऑन न करें** और पावर तुरंत हटा दें!\n**A.P. Enterprises** अल्ट्रासॉनिक क्लीनिंग व बर्न्ट SMD/IC रिप्लेसमेंट करके ज़्यादातर डिवाइस बचा लेता है — तुरंत लाएँ या कॉल करें: 📞 ${PHONE}`,
      `⚠️ **Urgent Tip:** Water/liquid ya short-circuit ke baad device ko **bilkul ON mat karein** — power/battery nikal dein!\n**A.P. Enterprises** lab ultrasonic cleaning + burnt IC/SMPS repair karke zyadaatar devices bacha leti hai! Abhi call karein: 📞 ${PHONE}`,
      `⚠️ **Urgent Tip:** Do **NOT** power on a liquid-damaged or surge-hit device — disconnect power immediately!\nOur lab performs ultrasonic cleaning and burnt SMD/IC replacement to save most boards. Call/WhatsApp ${PHONE} right away!`
    )
  },

  // ── AMC / RENTALS / ON-SITE / SHIPPING ──
  {
    id: 'amc_camc',
    tags: ['amc'],
    patterns: [[/(amc|camc|annual maintenance|contract|sla|preventive|quarterly|zero downtime|office it|school|hotel|hospital|factory|warehouse|it support|एएमसी|कॉन्ट्रैक्ट|मेंटेनेंस|ऑफिस|स्कूल|होटल|अस्पताल|फैक्ट्री)/i, 10]],
    reply: (p) => p(
      `**A.P. Enterprises** के **AMC & CAMC कॉन्ट्रैक्ट** Delhi NCR के ऑफिस, स्कूल, होटल, हॉस्पिटल और फैक्ट्री के लिए बेस्ट हैं:\n• क्वार्टरली प्रिवेंटिव चेकअप + रिमोट हेल्पडेस्क\n• तेज़ ऑन-साइट इंजीनियर विज़िट\n• **CAMC में स्टैंडबाय रिप्लेसमेंट सपोर्ट**\nकस्टम प्रपोज़ल के लिए कॉल करें: 📞 ${PHONE}`,
      `**A.P. Enterprises** ke **AMC & CAMC plans** Delhi NCR ke offices, schools, hotels, hospitals & factories ke liye best hain:\n• Quarterly preventive checkups + fast remote support\n• Priority on-site engineer dispatch\n• **CAMC me standby replacement support!**\nFree proposal: 📞 ${PHONE}`,
      `**A.P. Enterprises** **AMC & CAMC contracts** protect offices, schools, hotels, hospitals, and factories across Delhi NCR with:\n• Quarterly preventive maintenance & remote helpdesk\n• Priority on-site engineer visits\n• **Standby replacement hardware under CAMC**\nCall/WhatsApp ${PHONE} for a tailored proposal!`
    )
  },
  {
    id: 'it_rentals',
    tags: ['rental'],
    patterns: [[/(rent|rental|kiraya|kiraye|hire|lease|event|training|exam|short term|long term|temporary|किराए|किराया|रेंट|इवेंट)/i, 10]],
    reply: (p) => p(
      `जी हाँ! **A.P. Enterprises** **लैपटॉप, डेस्कटॉप, सर्वर, Cisco स्विच, प्रोजेक्टर और CCTV किट** को शॉर्ट-टर्म (इवेंट/ट्रेनिंग/एग्जाम) व लॉन्ग-टर्म (कॉर्पोरेट ऑफिस) रेंट पर बेस्ट रेट में उपलब्ध कराता है — ऑन-साइट सपोर्ट के साथ! 📞 ${PHONE}`,
      `Haan ji! **A.P. Enterprises** pe **Laptops, Desktops, Servers, Cisco Switches, Projectors & CCTV kits** short-term (events/exams/training) ya long-term corporate rental pe best rate + backup support ke saath milte hain! 📞 ${PHONE}`,
      `Yes! We offer flexible **short-term (events, exams, training) and long-term corporate IT rentals** for laptops, desktops, servers, Cisco switches, projectors, and CCTV kits with full backup support. Call/WhatsApp ${PHONE}!`
    )
  },
  {
    id: 'onsite_delivery_panindia',
    tags: ['delivery'],
    patterns: [[/(delivery|deliver|shipping|ship|courier|pickup|drop|home visit|on-?site|site visit|noida|gurgaon|gurugram|ghaziabad|faridabad|delhi ncr|mumbai|bangalore|bengaluru|pune|hyderabad|chennai|kolkata|jaipur|lucknow|pan india|outside delhi|डिलीवरी|कूरियर|पिकअप|नोएडा|गुड़गांव|गाजियाबाद|फरीदाबाद|भारत|ऑनसाइट)/i, 10]],
    reply: (p) => p(
      `✅ **Delhi NCR (Noida, Gurgaon, Ghaziabad, Faridabad, Delhi):** तेज़ **On-Site इंजीनियर विज़िट** + पिकअप/ड्रॉप सपोर्ट!\n✅ **Pan-India (पूरे भारत में):** सुरक्षित **Courier RMA शिपिंग** (Mumbai, Bengaluru, Pune, Hyderabad, Jaipur, Lucknow आदि) — ऑनलाइन ट्रैकिंग (${SITE_URL}/rma.html) के साथ! 📞 ${PHONE}`,
      `✅ **Delhi NCR (Delhi, Noida, Gurgaon, Ghaziabad, Faridabad):** Fast **on-site engineer visit** + pickup/drop available!\n✅ **Pan-India:** Safe **insured courier RMA shipping** from anywhere in India with live tracking at ${SITE_URL}/rma.html! 📞 ${PHONE}`,
      `✅ **Delhi NCR (Delhi, Noida, Gurugram, Ghaziabad, Faridabad):** Fast **on-site engineer visits** & pickup/drop.\n✅ **Pan-India:** Safe **courier RMA shipping** from any city in India with live tracking at ${SITE_URL}/rma.html! Call/WhatsApp ${PHONE}.`
    )
  },

  // ── RMA / WARRANTY / TURNAROUND / TRACKING ──
  {
    id: 'rma_portal',
    tags: ['rma'],
    patterns: [[/(rma|track|tracking|status|ticket|job ?sheet|check repair|where is my|mera device|ready|pickup status|portal|login|signup|otp|app|android|iphone|ios|ट्रैक|स्टेटस|टिकट|लॉगिन|ओटीपी|ऐप)/i, 10]],
    reply: (p) => p(
      `📲 अपनी रिपेयर की **लाइव स्थिति (Received → Diagnosed → Repairing → Ready → Delivered)** और **GST बिल** सीधे **${SITE_URL}/rma.html** पर देखें! आप हमारी वेबसाइट को Android/iPhone पर **App** की तरह इंस्टॉल भी कर सकते हैं। मदद के लिए: 📞 ${PHONE}`,
      `📲 Apne device ka **live repair status** aur **GST bill** seedha **${SITE_URL}/rma.html** pe track & download karein! Website ko aap Android/iPhone pe **App** ki tarah install bhi kar sakte ho! Help: 📞 ${PHONE}`,
      `📲 Track your repair live (**Received → Diagnosed → Repairing → Ready → Delivered**) and download GST invoices anytime at **${SITE_URL}/rma.html**! You can also install the portal as an Android/iOS app. Need help? Call/WhatsApp ${PHONE}.`
    )
  },
  {
    id: 'warranty_sla',
    tags: ['warranty'],
    patterns: [[/(warranty|guarantee|turnaround|how long|how many days|kitne din|kitna time|fast|urgent|express|same day|return|replace|वारंटी|गारंटी|कितने दिन|कितना समय|जल्दी|अर्जेंट)/i, 9]],
    reply: (p) => p(
      `⏱️ **A.P. Enterprises** में स्टैंडर्ड जांच सिर्फ **24 वर्किंग घंटों** में पूरी होती है! हर रिपेयर पर सर्विस **वारंटी**, जेनुइन पार्ट्स और पक्का GST बिल मिलता है। अर्जेंट/एक्सप्रेस केस के लिए कॉल करें: 📞 ${PHONE}`,
      `⏱️ Standard diagnosis sirf **24 business hours** me complete hoti hai! Saath me service **warranty**, genuine parts & live tracking at ${SITE_URL}/rma.html. Urgent/express service chahiye to Call/WhatsApp: 📞 ${PHONE}`,
      `⏱️ Standard hardware diagnosis finishes within **24 business hours**, backed by **service warranty**, genuine parts, and live tracking at ${SITE_URL}/rma.html. For urgent/same-day priority cases, call/WhatsApp ${PHONE}!`
    )
  },

  // ── CONTACT / ADDRESS / TIMING / CAREERS ──
  {
    id: 'contact_address_timing',
    tags: ['contact'],
    patterns: [[/(address|location|where|kahan|kha|office|shop|nehru place|metro|parking|raja house|time|timing|open|close|hours|sunday|holiday|saturday|kab khulta|contact|phone|number|call|email|gmail|whatsapp|map|direction|पता|कहाँ|कहां|दुकान|नेहरू|मेट्रो|समय|रविवार|खुला|नंबर|फ़ोन|फोन|ईमेल)/i, 10]],
    reply: (p) => p(
      `📍 **पता:** 208 Raja House, Nehru Place, New Delhi 110019 (Nehru Place Metro के पास)\n🕒 **समय:** सोमवार–शनिवार, सुबह **9:00 AM – शाम 7:00 PM** (रविवार बंद; WhatsApp अर्जेंट सपोर्ट उपलब्ध)\n📞 **Call/WhatsApp:** ${PHONE}\n✉️ **Email:** apenterprises333@gmail.com`,
      `📍 **Address:** 208 Raja House, Nehru Place, New Delhi 110019 (Near Nehru Place Metro)\n🕒 **Timing:** Mon–Sat, **9:00 AM – 7:00 PM** (Sunday closed; urgent WhatsApp available)\n📞 **Call/WhatsApp:** ${PHONE}\n✉️ **Email:** apenterprises333@gmail.com`,
      `📍 **Address:** 208 Raja House, Nehru Place, New Delhi 110019 (Near Nehru Place Metro)\n🕒 **Hours:** Mon–Sat, **9:00 AM – 7:00 PM IST** (Sunday closed; urgent WhatsApp available)\n📞 **Call/WhatsApp:** ${PHONE}\n✉️ **Email:** apenterprises333@gmail.com`
    )
  },
  {
    id: 'careers_jobs',
    tags: ['careers'],
    patterns: [[/(job|career|vacancy|hiring|intern|internship|engineer job|technician job|salary|resume|cv|apply|नौकरी|जॉब|वैकेंसी|इंटर्नशिप)/i, 11]],
    reply: (p) => p(
      `हम हमेशा टैलेंटेड **Networking Engineers, CCTV Technicians और Chip-Level Lab Experts** से मिलना पसंद करते हैं! अपना CV WhatsApp करें (${PHONE}) या ईमेल करें **apenterprises333@gmail.com** पर।`,
      `Hum hamesha skilled **Networking Engineers, CCTV Technicians & Chip-Level Experts** ka welcome karte hain! Apna resume WhatsApp karein (${PHONE}) ya mail karein **apenterprises333@gmail.com** pe!`,
      `We’re always glad to meet skilled **networking engineers, CCTV technicians, and chip-level repair specialists**! Send your CV via WhatsApp (${PHONE}) or email **apenterprises333@gmail.com**.`
    )
  }
];

function extractTopicContext(message, history = []) {
  const combined = [String(message || '')];
  const m = String(message || '');
  const topicMap = {
    cisco: 'Cisco / Switch / Router',
    firewall: 'Firewall / VPN',
    wifi: 'Wi-Fi / Access Point',
    cabling: 'Fiber / LAN Cabling',
    cctv: 'CCTV / DVR / NVR',
    biometric: 'Biometric / Access Control',
    server: 'Server / NAS / RAID',
    ups: 'UPS / Power Supply',
    laptop: 'Laptop / Desktop Repair',
    data: 'Data Recovery',
    printer: 'Printer / Scanner',
    software: 'Software / Cloud / OS',
    amc: 'AMC / CAMC Plan',
    rental: 'IT Equipment Rental'
  };
  let lastTag = '';
  if (Array.isArray(history)) {
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (!h || h.role !== 'user') continue;
      const t = String(h.text || '').toLowerCase();
      for (const intent of INTENTS) {
        if (!intent.tags || intent.tags[0] === 'general' || intent.tags[0] === 'pricing') continue;
        if (intent.patterns.some(([re]) => re.test(t))) {
          lastTag = intent.tags[0];
          break;
        }
      }
      if (lastTag) break;
    }
  }
  return { raw: m, lastTag, topicLabel: topicMap[lastTag] || '', combined };
}

function builtInReply(message, history = []) {
  const raw = String(message || '').trim();
  const q = raw.toLowerCase();
  const lang = detectLang(raw, history);
  const pick = (hi, hinglish, en) => (lang === 'hi' ? hi : lang === 'hinglish' ? hinglish : en);
  const ctx = extractTopicContext(raw, history);

  if (!raw) {
    return INTENTS[0].reply(pick, ctx);
  }

  // Score all intents so multi-topic questions get the BEST combination!
  const scored = [];
  for (const intent of INTENTS) {
    let score = 0;
    for (const [re, weight] of intent.patterns) {
      if (re.test(raw) || re.test(q)) score += weight;
    }
    if (score > 0) scored.push({ intent, score });
  }
  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 1) {
    return scored[0].intent.reply(pick, ctx);
  }
  if (scored.length >= 2) {
    // Combine up to 3 strong distinct intents (prioritizing technical topics before generic pricing!)
    const picked = [];
    for (const s of scored) {
      if (s.intent.id === 'greeting' && scored.some((x) => x.intent.id !== 'greeting' && x.score >= 9)) continue;
      if (s.intent.id === 'language_switch_hi' || s.intent.id === 'language_switch_en') {
        if (scored.length === 2 && picked.length === 0) picked.push(s);
        continue;
      }
      if (s.score >= 9 && !picked.some((p) => p.intent.id === s.intent.id)) {
        picked.push(s);
      }
      if (picked.length >= 3) break;
    }
    if (picked.length > 0) {
      return picked.map((x) => x.intent.reply(pick, ctx)).join('\n\n');
    }
    return scored[0].intent.reply(pick, ctx);
  }

  // Handle short affirmative / follow-up replies using conversation history
  if (/^(yes|haan|ha|ok|okay|sure|thik|theek|please|book|interested|haan ji|हाँ|जी|ठीक)\b/i.test(raw) && ctx.topicLabel) {
    return pick(
      `बढ़िया! **${ctx.topicLabel}** के लिए हमारे इंजीनियर आपकी तुरंत मदद कर सकते हैं। मॉडल/ज़रूरत लिखकर भेजें या सीधे WhatsApp करें: ${WA_LINK} (📞 ${PHONE}) | RMA: ${SITE_URL}/rma.html`,
      `Awesome! **${ctx.topicLabel}** ke liye hamari team turant help karne ke liye ready hai! Model/requirement WhatsApp karein: ${WA_LINK} (📞 ${PHONE}) | Live RMA: ${SITE_URL}/rma.html`,
      `Awesome! Our team is ready to help with **${ctx.topicLabel}** right away. Share your model/requirement on WhatsApp (${PHONE}) or register online at ${SITE_URL}/rma.html!`
    );
  }

  // Smart context-aware echo fallback (ZERO dead-ends!)
  const cleanSnippet = raw.replace(/[\r\n]+/g, ' ').slice(0, 80);
  return pick(
    `आपने **"${cleanSnippet}"** के बारे में पूछा — बहुत अच्छा सवाल! **A.P. Enterprises** (2016 से Nehru Place) में हम हर **IT Hardware, Cisco/Aruba Networking, Firewall, Wi-Fi, Fiber/LAN, CCTV/NVR, Server/Laptop Repair, Data Recovery, Rentals और AMC/CAMC** का सटीक समाधान देते हैं — 24h जांच और पक्के GST बिल के साथ।\n\nतुरंत एक्सपर्ट जवाब व बेस्ट रेट के लिए WhatsApp करें: 📞 ${PHONE}`,
    `Aapne **"${cleanSnippet}"** ke baare me pucha — accha sawal hai! **A.P. Enterprises** (Est. 2016, Nehru Place) har **IT Hardware, Cisco Networking, Firewall, Wi-Fi, Fiber/LAN, CCTV/NVR, Server/Laptop Repair, Data Recovery, Rentals & AMC/CAMC** ka best aur trusted solution deta hai — 24h diagnosis + GST bill ke saath!\n\nExact solution aur live quote ke liye seedha Call/WhatsApp karein: 📞 ${PHONE} ya ${SITE_URL}/rma.html dekhein.`,
    `Thanks for asking about **"${cleanSnippet}"**! At **A.P. Enterprises** (Est. 2016, Nehru Place, New Delhi), our certified engineers handle **Cisco/Aruba networking, firewalls, Wi-Fi, fiber/LAN cabling, CCTV/NVR, servers, laptops, data recovery, IT rentals, and AMC/CAMC** — backed by 24h diagnosis and official GST invoices.\n\nFor a tailored answer and best quote, call/WhatsApp 📞 ${PHONE} or visit ${SITE_URL}/rma.html!`
  );
}

async function generateAiReply(message, history = []) {
  const userText = String(message || '').trim().slice(0, 800);
  const safeHistory = Array.isArray(history) ? history.slice(-8) : [];
  if (!userText) {
    return { reply: builtInReply('hi', safeHistory), provider: 'ap-builtin' };
  }

  // Optional Gemini API (set GEMINI_API_KEY in .env for full generative LLM responses)
  const geminiKey = process.env.GEMINI_API_KEY || '';
  if (geminiKey) {
    try {
      const contents = safeHistory.map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(h.text || '').slice(0, 450) }]
      }));
      contents.push({ role: 'user', parts: [{ text: userText }] });
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { maxOutputTokens: 320, temperature: 0.45 }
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
      for (const h of safeHistory) {
        msgs.push({
          role: h.role === 'assistant' ? 'assistant' : 'user',
          content: String(h.text || '').slice(0, 450)
        });
      }
      msgs.push({ role: 'user', content: userText });
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`
        },
        body: JSON.stringify({ model: 'gpt-4o-mini', messages: msgs, max_tokens: 320, temperature: 0.45 }),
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

  return { reply: builtInReply(userText, safeHistory), provider: 'ap-builtin-v2' };
}

module.exports = { generateAiReply, builtInReply };
