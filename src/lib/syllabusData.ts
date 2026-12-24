import { PaperPatternSection, SyllabusModule, TimetableSlot } from '../types';

/**
 * Complete ITeS / BPO Training Syllabus (10 Modules, 200 Total Hours, 81 Sub-Topics)
 * Transcribed directly from the official NLS ITeS / BPO syllabus PDF.
 * Every sub-topic includes a super-simple English summary + Marathi summary
 * for instant offline reading and Text-to-Speech listening.
 */
export const ITES_SYLLABUS: SyllabusModule[] = [
  {
    id: 'ites_m1',
    number: 1,
    title: 'Computer & Digital Workplace Fundamentals',
    hours: 12,
    stream: 'ITES',
    subModules: [
      {
        id: '1.1',
        title: 'Introduction to computers: meaning, purpose, common uses and types of computers',
        summaryEn:
          'A computer is an electronic machine that takes information (input), works on it (process), and gives useful results (output). Offices use desktops, laptops, and tablets to type letters, save customer records, send emails, and do fast calculations.',
        summaryMr:
          'कॉम्प्युटर हे एक इलेक्ट्रॉनिक यंत्र आहे जे माहिती घेते (इनपुट), त्यावर प्रक्रिया करते आणि अचूक निकाल देते (आउटपुट). ऑफिसमध्ये पत्रे लिहिणे, ग्राहकांची माहिती सेव्ह करणे, ईमेल पाठवणे आणि जलद हिशोब करण्यासाठी डेस्कटॉप, लॅपटॉप आणि टॅब्लेट वापरतात.',
        example: 'Banking teller using a desktop PC to check account balance in 2 seconds.',
      },
      {
        id: '1.2',
        title: 'Hardware and software: basic components, system software and application software',
        summaryEn:
          'Hardware means the physical parts you can touch, like keyboard, screen, mouse, and CPU. Software means programs you see on screen that tell the computer what to do. System software (like Windows) runs the computer; application software (like Word or Excel) helps you finish tasks.',
        summaryMr:
          'हार्डवेअर म्हणजे कॉम्प्युटरचे हात लावता येणारे भाग जसे कीबोर्ड, माउस, मॉनिटर आणि CPU. सॉफ्टवेअर म्हणजे कॉम्प्युटरला काम सांगणारे प्रोग्राम्स. Windows हे सिस्टम सॉफ्टवेअर आहे, तर Word आणि Excel हे काम करण्याचे अ‍ॅप्लिकेशन सॉफ्टवेअर आहेत.',
      },
      {
        id: '1.3',
        title: 'Input and output devices: keyboard, mouse, scanner, monitor, printer and speakers',
        summaryEn:
          'Input devices put information inside the computer: keyboard (typing), mouse (clicking), and scanner (converting paper to digital). Output devices show results to you: monitor (screen), printer (paper copy), and speakers (sound).',
        summaryMr:
          'इनपुट डिव्हाइसेस माहिती कॉम्प्युटरमध्ये पाठवतात: कीबोर्ड, माउस आणि स्कॅनर. आउटपुट डिव्हाइसेस आपल्याला निकाल दाखवतात किंवा ऐकवतात: मॉनिटर (स्क्रीन), प्रिंटर (कागदी प्रत) आणि स्पीकर्स (आवाज).',
      },
      {
        id: '1.4',
        title: 'Operating systems: purpose, common features and basic navigation',
        summaryEn:
          'An Operating System (OS) like Windows 10/11 is the manager of the computer. It shows the desktop, Start menu, icons, and lets you open apps, control volume, connect Wi-Fi, and shut down safely.',
        summaryMr:
          'ऑपरेटिंग सिस्टम (जसे Windows) हे कॉम्प्युटरचे मॅनेजर असते. ते डेस्कटॉप, स्टार्ट मेनू आणि आयकॉन्स दाखवते आणि अ‍ॅप्स उघडणे, Wi-Fi जोडणे, आवाज कमी-जास्त करणे व सुरक्षित बंद करणे सोपे करते.',
      },
      {
        id: '1.5',
        title: 'Files and folders: creating, naming, saving, copying, moving, searching and deleting',
        summaryEn:
          'Think of a folder as a digital bag and a file as a paper inside it. Give clear names to files (example: "Aarti_Resume_2026"), save work regularly, use Copy-Paste to duplicate, Move to organize, Search to find quickly, and delete only unwanted files.',
        summaryMr:
          'फोल्डर म्हणजे डिजिटल बॅग आणि फाइल म्हणजे त्यातील कागद. फाइलला स्पष्ट नाव द्या, काम नियमित सेव्ह करा. डुप्लिकेटसाठी कॉपी-पेस्ट करा, योग्य जागी ठेवण्यासाठी मूव्ह करा, पटकन शोधण्यासाठी सर्च वापरा आणि नको असलेल्या फाइल्स डिलीट करा.',
      },
      {
        id: '1.6',
        title: 'Desktop and workstation: desktop elements, taskbar, shortcuts and window management',
        summaryEn:
          'The desktop is the first screen after login. The taskbar at the bottom shows open apps, time, and Wi-Fi. Learn Minimize (hide), Maximize (full screen), and Close (X) buttons, plus shortcuts like Alt+Tab to switch apps fast.',
        summaryMr:
          'लॉगिन केल्यावर दिसणारी पहिली स्क्रीन म्हणजे डेस्कटॉप. खालच्या टास्कबारवर सुरू असलेले अ‍ॅप्स, वेळ आणि Wi-Fi दिसतो. Minimize, Maximize आणि Close बटणे व Alt+Tab शॉर्टकट शिकल्यास काम जलद होते.',
      },
      {
        id: '1.7',
        title: 'Basic troubleshooting: identifying common issues, restarting safely and seeking support',
        summaryEn:
          'If a computer freezes or mouse stops working, stay calm. First check power cables, USB plugs, or internet icon. Try closing the stuck app or restarting safely. If it still fails, report clearly to IT support or your trainer.',
        summaryMr:
          'कॉम्प्युटर हँग झाल्यास किंवा माउस न चालल्यास घाबरू नका. आधी केबल, USB आणि इंटरनेट तपासा. नंतर सुरक्षित रिस्टार्ट करा. तरीही समस्या राहिल्यास IT सपोर्ट किंवा ट्रेनरला स्पष्ट सांगा.',
      },
    ],
  },
  {
    id: 'ites_m2',
    number: 2,
    title: 'Typing, Data Entry & Documentation',
    hours: 20,
    stream: 'ITES',
    subModules: [
      {
        id: '2.1',
        title: 'Keyboard introduction: key groups, function keys, navigation keys and numeric keypad',
        summaryEn:
          'A keyboard has 4 main zones: letter/number keys (typing), function keys F1–F12 (quick actions), arrow/navigation keys (moving cursor), and numeric keypad on the right (fast number entry like a calculator).',
        summaryMr:
          'कीबोर्डचे ४ मुख्य भाग असतात: अक्षरे व अंकांच्या बटणांचा भाग, F1–F12 फंक्शन कीज, वर-खाली जाण्यासाठी अ‍ॅरो कीज आणि उजवीकडचा कॅल्क्युलेटरसारखा न्यूमेरिक कीपॅड.',
      },
      {
        id: '2.2',
        title: 'Home-row keys: correct finger placement and posture',
        summaryEn:
          'Rest left fingers on A-S-D-F and right fingers on J-K-L-; with thumbs on Spacebar. Sit straight, keep wrists slightly raised, and feet flat on the floor so you type longer without pain.',
        summaryMr:
          'डाव्या हाताची बोटे A-S-D-F वर आणि उजव्या हाताची J-K-L-; वर ठेवा. दोन्ही अंगठे Spacebar वर ठेवा. पाठ सरळ ठेवून बसा, ज्यामुळे न थकता जास्त वेळ टायपिंग करता येते.',
      },
      {
        id: '2.3',
        title: 'Touch typing: learning to type without looking continuously at the keyboard',
        summaryEn:
          'Touch typing means looking at the screen, not the keys. Feel the tiny bumps on F and J keys to reset your hands without looking down. Daily 15-minute practice builds muscle memory quickly.',
        summaryMr:
          'टच टायपिंग म्हणजे कीबोर्डकडे न पाहता स्क्रीनकडे पाहून टाइप करणे. F आणि J बटणांवर असलेल्या छोट्या खुणेमुळे बोटे न पाहता योग्य जागी ठेवता येतात. रोज १५ मिनिटे सराव केल्यास वेग वाढतो.',
      },
      {
        id: '2.4',
        title: 'Typing speed (WPM): understanding words per minute and measuring progress',
        summaryEn:
          'WPM means Words Per Minute. Entry-level BPO and back-office jobs usually ask for 25 to 35 WPM. Track your WPM weekly on typing test sites to see clear improvement.',
        summaryMr:
          'WPM म्हणजे एका मिनिटात टाइप केलेले शब्द (Words Per Minute). BPO किंवा ऑफिस जॉबसाठी साधारण २५ ते ३५ WPM वेग लागतो. दर आठवड्याला तुमचा वेग तपासून प्रगती नोंदवा.',
      },
      {
        id: '2.5',
        title: 'Typing accuracy: reducing errors and checking typed information',
        summaryEn:
          'Speed is useful only when spelling and numbers are correct. Always aim for 95%+ accuracy before chasing high speed. Re-read phone numbers, dates, and names twice before saving.',
        summaryMr:
          'फक्त वेग असून उपयोग नाही, अचूकता जास्त महत्त्वाची आहे. ९५% पेक्षा जास्त अचूकता ठेवा. फोन नंबर, तारखा आणि नावे सेव्ह करण्यापूर्वी दोनदा तपासून पहा.',
      },
      {
        id: '2.6',
        title: 'MS Word documentation: creating, editing and saving documents',
        summaryEn:
          'MS Word helps create letters, resumes, applications, and reports. Open a blank document, type clearly, edit mistakes with Backspace/Delete, and press Ctrl+S every 5 minutes so work is never lost.',
        summaryMr:
          'MS Word वापरून पत्रे, बायोडाटा, अर्ज आणि रिपोर्ट्स तयार करता येतात. Blank Document उघडा, टाइप करा, चुका सुधारा आणि काम न जाण्यासाठी दर ५ मिनिटांनी Ctrl+S दाबून सेव्ह करा.',
      },
      {
        id: '2.7',
        title: 'Cut, copy and paste: moving and duplicating text safely',
        summaryEn:
          'Select text first. Use Ctrl+C to copy (keeps original), Ctrl+X to cut (moves text), and Ctrl+V to paste at the new spot. Made a mistake? Press Ctrl+Z to undo instantly.',
        summaryMr:
          'आधी मजकूर सिलेक्ट करा. कॉपी करण्यासाठी Ctrl+C, हलवण्यासाठी (कट) Ctrl+X आणि पेस्ट करण्यासाठी Ctrl+V वापरा. चूक झाल्यास Ctrl+Z दाबून मागे जा.',
      },
      {
        id: '2.8',
        title: 'Document formatting: fonts, alignment, spacing, bullets, numbering and page layout',
        summaryEn:
          'Clean formatting makes documents easy to read. Use one professional font (Calibri/Arial, size 11–12), bold headings, Left/Center alignment, bullet points for lists, proper line spacing, and clean margins before printing.',
        summaryMr:
          'चांगली फॉरमॅटिंग केल्याने कागदपत्रे प्रोफेशनल दिसतात. एकच साधा फॉन्ट (size 11–12), ठळक हेडिंग, बुलेट पॉइंट्स, योग्य अंतर (spacing) आणि प्रिंट करण्यापूर्वी योग्य पेज सेटिंग ठेवा.',
      },
    ],
  },
  {
    id: 'ites_m3',
    number: 3,
    title: 'Excel, Data Quality & Operational Reporting',
    hours: 20,
    stream: 'ITES',
    subModules: [
      {
        id: '3.1',
        title: 'Introduction to MS Excel: workbook, worksheet and spreadsheet uses',
        summaryEn:
          'Excel is a smart grid sheet used to store lists, attendance, salaries, and sales data. The full file is called a Workbook, and each tab inside it is a Worksheet.',
        summaryMr:
          'Excel हे डेटा, हजेरी, पगार आणि विक्रीचे हिशोब ठेवण्यासाठी वापरले जाणारे स्मार्ट शीट आहे. पूर्ण फाइलला Workbook म्हणतात आणि त्यातील प्रत्येक पानाला Worksheet म्हणतात.',
      },
      {
        id: '3.2',
        title: 'Rows, columns and cells: cell references, ranges and worksheet navigation',
        summaryEn:
          'Columns go top-to-bottom (A, B, C...) and rows go left-to-right (1, 2, 3...). Where a column and row meet is a Cell (like B3). A group of cells is a Range (like B2:B10).',
        summaryMr:
          'उभ्या रांगांना Columns (A, B, C) आणि आडव्या रांगांना Rows (1, 2, 3) म्हणतात. ते जिथे भेटतात तो बॉक्स म्हणजे Cell (उदा. B3). अनेक सेल्सच्या गटाला Range (उदा. B2:B10) म्हणतात.',
      },
      {
        id: '3.3',
        title: 'Data entry: entering, editing, sorting and organising information',
        summaryEn:
          'Keep one type of data per column (e.g., Name, Phone, Status). Use Sort (A–Z) to arrange names neatly and Filter to quickly view only specific rows like "Present" or "ITES Batch 1".',
        summaryMr:
          'प्रत्येक कॉलममध्ये एकाच प्रकारची माहिती ठेवा (नाव, फोन, स्टेटस). नावे क्रमाने लावण्यासाठी Sort (A–Z) आणि विशिष्ट माहिती पाहण्यासाठी Filter वापरा.',
      },
      {
        id: '3.4',
        title: 'Basic Excel formulas: formula structure and use of cell references',
        summaryEn:
          'Every Excel formula starts with the equals sign (=). Example: =B2+C2 adds the values inside B2 and C2. Always use cell references instead of typing fixed numbers so answers update automatically.',
        summaryMr:
          'Excel मधील प्रत्येक फॉर्म्युला "=" चिन्हाने सुरू होतो. उदा. =B2+C2 ने B2 आणि C2 ची बेरीज होते. नंबर बदलल्यास उत्तर आपोआप बदलण्यासाठी नेहमी सेल रेफरन्स वापरा.',
      },
      {
        id: '3.5',
        title: 'SUM, AVERAGE and COUNT: applying common calculation functions',
        summaryEn:
          'Use =SUM(B2:B10) to add numbers, =AVERAGE(B2:B10) to find the mean score, and =COUNT(B2:B10) to count how many numeric entries exist. These 3 formulas save hours of manual work.',
        summaryMr:
          'एकूण बेरजेसाठी =SUM(B2:B10), सरासरीसाठी =AVERAGE(B2:B10) आणि किती नोंदी आहेत हे मोजण्यासाठी =COUNT(B2:B10) वापरा. या ३ फॉर्म्युल्यांमुळे खूप वेळ वाचतो.',
      },
      {
        id: '3.6',
        title: 'Percentage calculation: calculating percentages and interpreting results',
        summaryEn:
          'Formula: =(Obtained / Total) * 100 or format cell as %. Example: 40 present days out of 50 total days = 80% attendance. Percentages make comparisons easy for managers.',
        summaryMr:
          'टक्केवारी काढण्याचा फॉर्म्युला: =(मिळालेले / एकूण) * 100. उदा. ५० पैकी ४० दिवस हजर म्हणजे ८०% हजेरी. टक्केवारीमुळे तुलना करणे खूप सोपे होते.',
      },
      {
        id: '3.7',
        title: 'Customer data handling: consistent entry, validation and careful handling of records',
        summaryEn:
          'Always follow the same format (e.g., 10-digit phone numbers, proper capital letters for names). Never share customer lists with outsiders and double-check for duplicate rows.',
        summaryMr:
          'डेटा नेहमी एकसारख्या फॉरमॅटमध्ये लिहा (उदा. १० अंकी फोन नंबर, नावाचे पहिले अक्षर कॅपिटल). ग्राहकांची माहिती कोणालाही शेअर करू नका आणि डुप्लिकेट नोंदी तपासा.',
      },
      {
        id: '3.8',
        title: 'Operational reporting: preparing simple tables, summaries and status reports',
        summaryEn:
          'A good report shows only what managers need: clear title, date, total calls/orders, pending items, and bold summary row at the bottom. Add borders and highlight important numbers.',
        summaryMr:
          'चांगल्या रिपोर्टमध्ये स्पष्ट हेडिंग, तारीख, एकूण काम, प्रलंबित काम आणि खाली एकूण बेरीज (Total) असणे आवश्यक आहे. टेबलला बॉर्डर लावल्यास तो वाचायला सोपा होतो.',
      },
    ],
  },
  {
    id: 'ites_m4',
    number: 4,
    title: 'Internet, Email & Google Workspace',
    hours: 12,
    stream: 'ITES',
    subModules: [
      {
        id: '4.1',
        title: 'Introduction to the internet: basic concepts, connectivity and common uses',
        summaryEn:
          'The internet connects millions of computers worldwide via Wi-Fi or mobile data (4G/5G). It lets us search answers, join video calls, send emails, and access cloud files from anywhere.',
        summaryMr:
          'इंटरनेटमुळे जगभरातील कॉम्प्युटर्स Wi-Fi किंवा मोबाइल डेटाने जोडलेले असतात. त्यामुळे माहिती शोधणे, व्हिडिओ कॉल, ईमेल आणि फाइल्स कुठूनही पाहता येतात.',
      },
      {
        id: '4.2',
        title: 'Uses of the internet: learning, communication, research and workplace tasks',
        summaryEn:
          'At work, use the internet smartly for emails, checking maps/tracking, learning new tools, filling online forms, and finding verified information—not wasting hours scrolling social media.',
        summaryMr:
          'ऑफिसमध्ये इंटरनेटचा वापर ईमेल, ऑनलाइन फॉर्म, नकाशे, नवीन कौशल्ये शिकणे आणि अधिकृत माहिती शोधण्यासाठी करा. कामाच्या वेळेत त्याचा योग्य उपयोग करा.',
      },
      {
        id: '4.3',
        title: 'Web browser – Google Chrome: tabs, bookmarks, downloads and browser settings',
        summaryEn:
          'Chrome opens websites. Use Tabs (Ctrl+T) to open multiple pages in one window, Bookmarks (Ctrl+D) to save daily work sites, and Downloads (Ctrl+J) to find files you saved.',
        summaryMr:
          'Chrome मध्ये वेबसाइट्स उघडतात. एकाच वेळी अनेक पाने पाहण्यासाठी Tabs (Ctrl+T), रोज लागणाऱ्या साइट्स सेव्ह करण्यासाठी Bookmarks (Ctrl+D) आणि सेव्ह फाइलसाठी Downloads (Ctrl+J) वापरा.',
      },
      {
        id: '4.4',
        title: 'Search engines: using keywords and evaluating search results',
        summaryEn:
          'Instead of long sentences, type short clear keywords in Google (e.g., "formal leave email format"). Always trust official websites (.gov, .edu, well-known brands) and verify answers.',
        summaryMr:
          'Google वर मोठे वाक्य लिहिण्याऐवजी छोटे मुख्य शब्द (keywords) शोधा. उदा. "leave email format". नेहमी अधिकृत व विश्वासार्ह वेबसाइटवरीलच माहिती तपासून घ्या.',
      },
      {
        id: '4.5',
        title: 'Create an email ID: account basics and responsible account management',
        summaryEn:
          'Choose a clean professional email ID using your real name (like aarti.jadhav2026@gmail.com). Remember your password safely, add recovery mobile number, and always log out on shared office PCs.',
        summaryMr:
          'स्वतःच्या खऱ्या नावाने प्रोफेशनल ईमेल आयडी बनवा (उदा. aarti.jadhav@gmail.com). पासवर्ड सुरक्षित लक्षात ठेवा आणि इतरांच्या किंवा ऑफिसच्या शेअर्ड कॉम्प्युटरवरून नेहमी Log Out करा.',
      },
      {
        id: '4.6',
        title: 'Send and receive emails: composing, replying, forwarding and attaching files',
        summaryEn:
          'Tap Compose to write a new email with a clear Subject line. Use Reply to answer the sender, Forward to pass an email to someone else, and the paperclip icon to attach PDFs or photos.',
        summaryMr:
          'नवीन ईमेलसाठी Compose दाबा व स्पष्ट Subject लिहा. उत्तर देण्यासाठी Reply, दुसऱ्याला पाठवण्यासाठी Forward आणि फोटो किंवा PDF जोडण्यासाठी पिन (Attach) आयकॉन वापरा.',
      },
      {
        id: '4.7',
        title: 'To, CC and BCC: understanding recipients and email-copy fields',
        summaryEn:
          'To = main person who must reply. CC (Carbon Copy) = people who should just see the update (like your manager). BCC (Blind Carbon Copy) = hidden recipients whose email IDs others cannot see.',
        summaryMr:
          'To = मुख्य व्यक्ती ज्याने उत्तर द्यायचे आहे. CC = ज्यांना फक्त माहिती असावी (उदा. मॅनेजर). BCC = ज्यांचे ईमेल पत्ते इतरांना दिसू नयेत अशी गुप्त कॉपी.',
      },
      {
        id: '4.8',
        title: 'Google Drive and Docs: creating, storing, sharing and collaborating on documents',
        summaryEn:
          'Google Drive stores your files online so they stay safe even if your phone breaks. Google Docs auto-saves every word and lets trainers/team members comment and edit together using a share link.',
        summaryMr:
          'Google Drive मध्ये फाइल्स ऑनलाइन सुरक्षित राहतात, फोन हरवला तरी डेटा जात नाही. Google Docs मध्ये टाइप केलेले आपोआप सेव्ह होते आणि लिंकने इतरांसोबत एकाच वेळी काम करता येते.',
      },
    ],
  },
  {
    id: 'ites_m5',
    number: 5,
    title: 'Cybersecurity, Privacy & Digital Payments',
    hours: 12,
    stream: 'ITES',
    subModules: [
      {
        id: '5.1',
        title: 'Introduction to cybersecurity: common digital risks and safe habits',
        summaryEn:
          'Cybersecurity means protecting phones, computers, and accounts from hackers, viruses, and online scams. Lock your screen, keep apps updated, and never install unknown APK files.',
        summaryMr:
          'सायबर सुरक्षा म्हणजे आपला फोन, कॉम्प्युटर आणि खाती हॅकर्स, व्हायरस व फसवणुकीपासून वाचवणे. स्क्रीन लॉक ठेवा, अ‍ॅप्स अपडेट ठेवा आणि अनोळखी फाइल्स/APK कधीही इन्स्टॉल करू नका.',
      },
      {
        id: '5.2',
        title: 'Strong passwords: creating unique passwords and protecting account access',
        summaryEn:
          'Use at least 8–12 characters mixing CAPITAL letters, small letters, numbers, and symbols (e.g., Nls@2026!Train). Never use "1234", birthdates, or share your password with anyone.',
        summaryMr:
          'किमान ८ ते १२ अक्षरांचा पासवर्ड ठेवा ज्यात मोठी अक्षरे, छोटी अक्षरे, अंक आणि चिन्हे (@, #) असतील. कधीही "1234", वाढदिवस किंवा नाव पासवर्ड म्हणून ठेवू नका.',
      },
      {
        id: '5.3',
        title: 'Online safety: safe browsing, downloads and use of public networks',
        summaryEn:
          'Look for the lock icon (https://) before typing private details. Avoid banking or logging into work accounts on free public Wi-Fi at stations or cafes.',
        summaryMr:
          'वैयक्तिक माहिती टाकण्यापूर्वी वेबसाइटवर लॉक चिन्ह (https://) आहे का ते पहा. रेल्वे स्टेशन किंवा कॅफेच्या मोफत पब्लिक Wi-Fi वर बँक व्यवहार कधीही करू नका.',
      },
      {
        id: '5.4',
        title: 'Phishing and fraud awareness: recognising suspicious messages, links and requests',
        summaryEn:
          'Scammers send fake SMS/WhatsApp saying "KYC blocked", "Lottery won", or "Urgent OTP". Never click unknown links and NEVER share your OTP, PIN, or CVV with any caller.',
        summaryMr:
          'फसवणूक करणारे "KYC बंद झाले", "लॉटरी लागली" असे खोटे मेसेज पाठवतात. अनोळखी लिंकवर क्लिक करू नका आणि कोणालाही OTP, UPI PIN किंवा CVV नंबर कधीही सांगू नका.',
      },
      {
        id: '5.5',
        title: 'Data privacy: understanding why personal and organisational information matters',
        summaryEn:
          'Customer phone numbers, Aadhaar, bank records, and company files are confidential. In BPO jobs, leaking customer data is a serious crime and can cause job loss.',
        summaryMr:
          'ग्राहकांचे फोन नंबर, आधार कार्ड, बँक माहिती आणि कंपनीचे रेकॉर्ड गुप्त असतात. BPO नोकरीत ग्राहकांचा डेटा बाहेर देणे गंभीर गुन्हा आहे.',
      },
      {
        id: '5.6',
        title: 'Personal information protection: limiting sharing and checking permissions',
        summaryEn:
          'Before installing an app, check why it asks for Contacts, Camera, or SMS permission. On social media, avoid posting your home address, ID cards, or live travel tickets.',
        summaryMr:
          'कोणतेही अ‍ॅप इन्स्टॉल करताना त्याला Contacts, SMS किंवा कॅमेऱ्याची खरंच गरज आहे का ते पहा. सोशल मीडियावर घरचा पत्ता, ओळखपत्र किंवा तिकिटाचा फोटो टाकू नका.',
      },
      {
        id: '5.7',
        title: 'UPI and digital payments: basic payment concepts and safe transaction practices',
        summaryEn:
          'Remember one golden rule of UPI: you enter your UPI PIN ONLY to SEND money, NEVER to RECEIVE money! Always verify the receiver name before paying and double-check the amount.',
        summaryMr:
          'UPI चा एक सुवर्ण नियम लक्षात ठेवा: पैसे पाठवण्यासाठीच PIN टाकायचा असतो, पैसे मिळवण्यासाठी कधीही PIN लागत नाही! पैसे पाठवण्यापूर्वी समोरच्याचे नाव आणि रक्कम नक्की तपासा.',
      },
    ],
  },
  {
    id: 'ites_m6',
    number: 6,
    title: 'Workplace English & Listening for Customer Support',
    hours: 24,
    stream: 'ITES',
    subModules: [
      {
        id: '6.1',
        title: 'Basic English communication: everyday workplace expressions and clear sentences',
        summaryEn:
          'Use short, clear sentences at work: "Good morning", "Please wait a moment", "I will check and update you", and "Thank you for your help." Simple correct English always beats difficult words.',
        summaryMr:
          'ऑफिसमध्ये छोटी व स्पष्ट वाक्ये वापरा: "Good morning", "Please wait a moment", "I will check and update you". कठीण शब्दांपेक्षा साधे व योग्य इंग्रजी नेहमी जास्त प्रभावी असते.',
      },
      {
        id: '6.2',
        title: 'Self-introduction: introducing oneself professionally and confidently',
        summaryEn:
          'Follow 4 steps: Greeting → Name & Area → NLS Training & Skills → Career Goal. Smile, speak at medium speed, and end with "Thank you for this opportunity."',
        summaryMr:
          '४ सोप्या पायऱ्या वापरा: अभिवादन → नाव व राहण्याचे ठिकाण → NLS चे प्रशिक्षण व कौशल्ये → भविष्यातील ध्येय. हसतमुखाने, स्पष्ट बोला आणि शेवटी "Thank you" म्हणा.',
      },
      {
        id: '6.3',
        title: 'Workplace vocabulary: common words used in offices and customer support',
        summaryEn:
          'Learn daily office words: schedule (plan/time), confirm (check true), escalate (send to senior), follow-up (check again), deadline (last date), issue (problem), and resolution (solution).',
        summaryMr:
          'दररोज ऑफिसमध्ये लागणारे शब्द शिका: schedule (वेळापत्रक), confirm (खात्री करणे), escalate (वरिष्ठांकडे पाठवणे), deadline (शेवटची तारीख), issue (समस्या) आणि resolution (उपाय).',
      },
      {
        id: '6.4',
        title: 'Grammar basics: sentence structure, tenses, articles, prepositions and question forms',
        summaryEn:
          'Basic rule: Subject + Verb + Object ("I check emails"). Use correct time words: Yesterday (past), Today (present), Tomorrow (future). Use polite question starters like "Could you..." or "May I..."',
        summaryMr:
          'सोपा नियम: कर्ता + क्रियापद + कर्म. काळ योग्य वापरा: काल (past), आज (present), उद्या (future). प्रश्न विचारताना नेहमी "Could you..." किंवा "May I..." अशी नम्र सुरुवात करा.',
      },
      {
        id: '6.5',
        title: 'Listening skills: understanding instructions, details and customer concerns',
        summaryEn:
          'Good agents listen first without interrupting. Note down names, order numbers, and the main problem while listening. Repeat the key detail back to confirm you heard it right.',
        summaryMr:
          'चांगला प्रतिनिधी आधी शांतपणे ऐकतो, मध्ये बोलत नाही. ऐकताना नाव, ऑर्डर नंबर आणि मुख्य अडचण लिहून घ्या. खात्री करण्यासाठी ती माहिती ग्राहकासमोर पुन्हा सांगा.',
      },
      {
        id: '6.6',
        title: 'Speaking practice: pronunciation, fluency and clear delivery',
        summaryEn:
          'Speak slowly, open your mouth clearly, and pause between ideas. Practice reading aloud 5 minutes daily plus 15 minutes on Duolingo to build natural English confidence.',
        summaryMr:
          'हळू, स्पष्ट व प्रत्येक शब्द नीट उच्चारून बोला. आत्मविश्वास वाढवण्यासाठी रोज ५ मिनिटे मोठ्याने वाचा आणि १५ मिनिटे Duolingo अ‍ॅपवर सराव करा.',
      },
      {
        id: '6.7',
        title: 'Professional communication: politeness, tone, clarity and appropriate language',
        summaryEn:
          'Use "magic polite words": Please, Sorry, Thank you, Excuse me, Certainly. Never argue, shout, or use slang words even if the customer sounds frustrated.',
        summaryMr:
          'नेहमी नम्र शब्द वापरा: Please, Sorry, Thank you, Certainly. ग्राहक रागावला तरी कधीही वाद घालू नका किंवा रागाच्या स्वरात बोलू नका.',
      },
      {
        id: '6.8',
        title: 'Conversation practice: asking for clarification, confirming details and closing conversations',
        summaryEn:
          'If you missed something, politely ask: "Could you please repeat that slowly?" Before ending, confirm the next step and close warmly: "Is there anything else I can assist you with today?"',
        summaryMr:
          'एखादी गोष्ट नीट न समजल्यास नम्रपणे विचारा: "Could you please repeat that?" बोलणे संपवताना पुढची पायरी स्पष्ट करा आणि म्हणा: "Is there anything else I can help you with today?"',
      },
    ],
  },
  {
    id: 'ites_m7',
    number: 7,
    title: 'Voice Process & Telephone Support',
    hours: 32,
    stream: 'ITES',
    subModules: [
      {
        id: '7.1',
        title: 'Introduction to BPO: meaning, service models and basic industry roles',
        summaryEn:
          'BPO means Business Process Outsourcing — companies hire specialist teams to handle customer calls, emails, data entry, and support. Roles include Customer Care Executive, Chat Agent, and Back-Office Associate.',
        summaryMr:
          'BPO म्हणजे दुसऱ्या कंपनीचे ग्राहक सेवा, कॉल, ईमेल किंवा डेटा एन्ट्रीचे काम सांभाळणे. यात कस्टमर केअर, चॅट सपोर्ट आणि बॅक-ऑफिस अशा नोकऱ्या मिळतात.',
      },
      {
        id: '7.2',
        title: 'Voice process: overview of customer support through telephone calls',
        summaryEn:
          'In a voice process, you help customers live over the phone using a headset and computer system. Clear voice, calm energy, and accurate note-taking are your superpowers.',
        summaryMr:
          'व्हॉइस प्रोसेसमध्ये हेडसेट आणि कॉम्प्युटर वापरून ग्राहकांना थेट फोनवर मदत केली जाते. स्पष्ट आवाज, शांत स्वभाव आणि अचूक नोंदी ठेवणे खूप महत्त्वाचे असते.',
      },
      {
        id: '7.3',
        title: 'Inbound and outbound calls: purpose and differences between call types',
        summaryEn:
          'Inbound = customers call YOU for help (complaints, balance check, orders). Outbound = YOU call customers (follow-ups, reminders, feedback, sales).',
        summaryMr:
          'इनबाउंड कॉल = ग्राहक मदतीसाठी तुम्हाला फोन करतो. आउटबाउंड कॉल = तुम्ही ग्राहकांना फोन करता (फॉलो-अप, स्मरणपत्र किंवा फीडबॅकसाठी).',
      },
      {
        id: '7.4',
        title: 'Telephone etiquette: greeting, tone, pace, courtesy and call discipline',
        summaryEn:
          'Answer within 3 rings, sit straight and smile (people hear your smile!). Never chew gum, keep mic 2 fingers from mouth, and ask permission before putting anyone on hold.',
        summaryMr:
          '३ रिंगच्या आत कॉल उचला, हसतमुखाने बोला. काहीही खात बोलू नका, माइक योग्य अंतरावर ठेवा आणि कॉल होल्डवर ठेवण्यापूर्वी ग्राहकाची परवानगी घ्या.',
      },
      {
        id: '7.5',
        title: 'Call handling: opening, understanding, responding, confirming and closing',
        summaryEn:
          'Every professional call follows 5 steps: 1) Greeting 2) Listen & Understand 3) Give Solution / Answer 4) Confirm Customer is Satisfied 5) Warm Closing.',
        summaryMr:
          'प्रत्येक प्रोफेशनल कॉलच्या ५ पायऱ्या असतात: १) अभिवादन २) समस्या समजून घेणे ३) योग्य उपाय सांगणे ४) खात्री करणे ५) नम्रपणे निरोप घेणे.',
      },
      {
        id: '7.6',
        title: 'Greeting customers: professional opening statements and identity checks where appropriate',
        summaryEn:
          'Standard opening: "Good morning! Thank you for calling [Company]. My name is [Name]. How may I help you today?" Verify name, DOB, or registered phone before sharing private account info.',
        summaryMr:
          'सुरुवातीला स्पष्ट बोला: "Good morning! Thank you for calling. My name is [Name]. How may I help you?" कोणतीही खाजगी माहिती देण्यापूर्वी ग्राहकाची ओळख नक्की तपासा.',
      },
      {
        id: '7.7',
        title: 'Handling customer queries: listening, asking relevant questions and giving clear information',
        summaryEn:
          'Ask simple questions to pinpoint the issue ("Which date did you order?"). Give step-by-step answers and never guess or make false promises.',
        summaryMr:
          'समस्या नेमकी समजण्यासाठी छोटे प्रश्न विचारा. पायरी-पायरीने स्पष्ट उत्तर द्या. स्वतःहून अंदाज बांधून चुकीचे आश्वासन कधीही देऊ नका.',
      },
      {
        id: '7.8',
        title: 'Call documentation: recording accurate notes and updating call outcomes',
        summaryEn:
          'Right after every call, type crisp notes: Reason for call + Action taken + Promise/Follow-up date. This is called call disposition / wrap-up.',
        summaryMr:
          'प्रत्येक कॉल संपल्यावर लगेच थोडक्यात नोंद करा: कॉलचे कारण + केलेली कारवाई + पुढचा फॉलो-अप. यामुळे इतर सहकाऱ्यांनाही पूर्ण माहिती मिळते.',
      },
      {
        id: '7.9',
        title: 'Mock call practice: role-play scenarios, feedback and improvement',
        summaryEn:
          'Practice real phone scenarios with classmates acting as customers (late delivery, refund query, password help). Listen to feedback calmly and improve one thing every round.',
        summaryMr:
          'मित्रांसोबत खऱ्या कॉलचा सराव (रोल-प्ले) करा जसे उशिरा डिलिव्हरी किंवा रिफंड. ट्रेनरने दिलेल्या सूचना शांतपणे स्वीकारून प्रत्येक सरावात सुधारणा करा.',
      },
    ],
  },
  {
    id: 'ites_m8',
    number: 8,
    title: 'Non-Voice Operations',
    hours: 32,
    stream: 'ITES',
    subModules: [
      {
        id: '8.1',
        title: 'Introduction to non-voice process: overview of text-based and back-office support',
        summaryEn:
          'Non-voice roles handle work through writing and data—no phone calls! This includes email support, live chat, support tickets, verification, and back-office records.',
        summaryMr:
          'नॉन-व्हॉइस कामात फोन कॉल नसतात, तर लिखित संदेश आणि डेटाचे काम असते. यात ईमेल सपोर्ट, लाइव्ह चॅट, तिकीट व्यवस्थापन आणि बॅक-ऑफिस कामांचा समावेश होतो.',
      },
      {
        id: '8.2',
        title: 'Email support: reading, categorising and responding to customer emails',
        summaryEn:
          'Read the full email carefully, label it by topic (Billing, Delivery, Technical), answer every question the customer asked, and double-check spellings before clicking Send.',
        summaryMr:
          'ग्राहकाचा पूर्ण ईमेल नीट वाचा, त्याचा प्रकार ओळखा (बिलिंग, डिलिव्हरी), विचारलेल्या प्रत्येक प्रश्नाचे उत्तर द्या आणि पाठवण्यापूर्वी स्पेलिंग तपासा.',
      },
      {
        id: '8.3',
        title: 'Chat support: concise, polite and accurate written communication',
        summaryEn:
          'Chat customers want fast replies! Send short, friendly 1–2 line messages, avoid ALL CAPS (looks like shouting), and always thank them for waiting.',
        summaryMr:
          'चॅटवर ग्राहकांना जलद उत्तर हवे असते. छोटी, स्पष्ट आणि नम्र १–२ ओळींची वाक्ये पाठवा. सर्व कॅपिटल अक्षरे (ALL CAPS) टाळा आणि वाट पाहिल्याबद्दल आभार माना.',
      },
      {
        id: '8.4',
        title: 'Ticket management: creating, updating, prioritising and closing support tickets',
        summaryEn:
          'A ticket is a numbered digital complaint slip. Mark High Priority for urgent issues, update progress clearly (Open → In Progress → Resolved), and close only after fixing the issue.',
        summaryMr:
          'तिकीट म्हणजे ग्राहकाच्या तक्रारीची नंबर असलेली डिजिटल नोंद. तातडीच्या समस्येला High Priority द्या, स्थिती अपडेट करत राहा आणि समस्या सुटल्यावरच तिकीट बंद करा.',
      },
      {
        id: '8.5',
        title: 'Back-office operations: data processing, record updates and administrative workflows',
        summaryEn:
          'Back-office teams work behind the scenes: checking KYC forms, updating addresses, verifying invoices, and entering clean records into company software accurately.',
        summaryMr:
          'बॅक-ऑफिस टीम पडद्यामागून काम करते: KYC फॉर्म तपासणे, पत्ता अपडेट करणे, बिलांची खात्री करणे आणि कंपनीच्या सॉफ्टवेअरमध्ये अचूक डेटा भरणे.',
      },
      {
        id: '8.6',
        title: 'Email writing: subject lines, structure, tone, clarity and proofreading',
        summaryEn:
          'Structure: Clear Subject → Polite Greeting → Short Main Message → Action Needed → Professional Closing with your Name. Always proofread once before hitting Send.',
        summaryMr:
          'ईमेलची रचना: स्पष्ट विषय → नम्र अभिवादन → मुख्य संदेश थोडक्यात → आवश्यक कारवाई → शेवटी नाव व आभार. पाठवण्यापूर्वी एकदा नक्की वाचून पहा.',
      },
      {
        id: '8.7',
        title: 'Customer query handling: understanding requests and providing appropriate responses',
        summaryEn:
          'Empathize first ("Sorry for the delay"), explain what you checked, give the clear solution with exact timeline, and offer further help.',
        summaryMr:
          'आधी सहानुभूती दाखवा ("विलंबाबद्दल क्षमस्व"), नंतर काय तपासले ते सांगा आणि अचूक वेळेसह स्पष्ट उपाय द्या.',
      },
      {
        id: '8.8',
        title: 'Practical activities: sample email, chat and ticket-handling exercises',
        summaryEn:
          'Practice drafting real responses to angry delivery complaints, login issues, and refund requests within time limits to build workplace speed.',
        summaryMr:
          'वेळेच्या मर्यादेत उशिरा डिलिव्हरी, लॉगिन अडचण आणि रिफंड विनंतीसाठी खरी उत्तरे लिहिण्याचा सराव करा, ज्यामुळे कामाचा वेग वाढतो.',
      },
    ],
  },
  {
    id: 'ites_m9',
    number: 9,
    title: 'CRM, L1 Helpdesk & Service Workflows',
    hours: 16,
    stream: 'ITES',
    subModules: [
      {
        id: '9.1',
        title: 'Introduction to CRM: purpose of customer relationship management systems',
        summaryEn:
          'CRM software remembers every customer’s history in one place—their phone, past orders, calls, and issues—so any team member can help them smoothly.',
        summaryMr:
          'CRM सॉफ्टवेअरमध्ये ग्राहकाची सर्व माहिती एकाच जागी असते—त्याचा फोन, जुन्या ऑर्डर्स, कॉल्स आणि तक्रारी. यामुळे कोणीही त्याला सहज मदत करू शकतो.',
      },
      {
        id: '9.2',
        title: 'Organisations: maintaining company or account records',
        summaryEn:
          'Store business client details cleanly under Organisations: company name, office address, GST/city, main contact, and active service plan.',
        summaryMr:
          'कंपनी ग्राहकांची माहिती Organisations मध्ये स्वच्छ ठेवा: कंपनीचे नाव, पत्ता, शहर, मुख्य संपर्क व्यक्ती आणि सुरू असलेला प्लॅन.',
      },
      {
        id: '9.3',
        title: 'Contacts: creating and updating individual contact information',
        summaryEn:
          'Every individual person has a Contact card. Verify spellings, phone number, email, and link them to the right Organisation to avoid duplicate profiles.',
        summaryMr:
          'प्रत्येक व्यक्तीची स्वतंत्र नोंद Contact मध्ये ठेवा. नाव, फोन नंबर आणि ईमेल अचूक भरा आणि डुप्लिकेट नोंदी तयार होऊ देऊ नका.',
      },
      {
        id: '9.4',
        title: 'Opportunities: understanding and recording potential business opportunities',
        summaryEn:
          'An Opportunity is a possible future sale or upgrade a customer showed interest in. Record the product name, expected value, and follow-up date.',
        summaryMr:
          'Opportunity म्हणजे संभाव्य विक्री किंवा ग्राहकाने दाखवलेली स्वारस्य. कोणते उत्पादन हवे आहे, अंदाजे किंमत आणि पुढच्या कॉलची तारीख नोंदवा.',
      },
      {
        id: '9.5',
        title: 'Interactions: recording calls, emails, meetings and other customer touchpoints',
        summaryEn:
          'Log every call, email, WhatsApp, or visit immediately under Interactions. Clear history stops customers from repeating their story twice.',
        summaryMr:
          'प्रत्येक कॉल, ईमेल किंवा भेटीची नोंद लगेच Interactions मध्ये करा. यामुळे ग्राहकाला तीच गोष्ट वारंवार सांगावी लागत नाही.',
      },
      {
        id: '9.6',
        title: 'Sales pipeline: understanding stages used to track opportunities',
        summaryEn:
          'Pipeline shows where each deal stands: New Lead → Contacted → Demo/Quote → Negotiation → Won (or Lost). Moving deals forward keeps revenue clear.',
        summaryMr:
          'सेल्स पाइपलाइन म्हणजे प्रत्येक डीलची अवस्था: नवीन ग्राहक → संपर्क → कोटेशन → चर्चा → डील पक्की (Won) किंवा रद्द (Lost).',
      },
      {
        id: '9.7',
        title: 'Lead management: recording, assigning and following up leads',
        summaryEn:
          'A Lead is a fresh inquiry (from a website, ad, or referral). Record it quickly, assign it to the right agent, and follow up within 24 hours.',
        summaryMr:
          'Lead म्हणजे वेबसाइट किंवा जाहिरातीतून आलेली नवीन चौकशी. ती लगेच नोंदवा, योग्य टीमला द्या आणि २४ तासांत संपर्क साधा.',
      },
      {
        id: '9.8',
        title: 'Customer support tickets: logging issues, tracking progress and documenting resolution',
        summaryEn:
          'When a user reports a problem, open a ticket with category, screenshot/details, status updates, and exact closing notes once fixed.',
        summaryMr:
          'समस्या आल्यावर तिकीट तयार करून त्यात प्रकार, स्क्रीनशॉट, स्थितीचे अपडेट्स आणि समस्या कशी सोडवली याची स्पष्ट नोंद करा.',
      },
      {
        id: '9.9',
        title: 'L1 helpdesk basics: first-level support, issue classification and escalation',
        summaryEn:
          'L1 (Level 1) agents solve common issues first (password resets, basic setup, status checks). Complex technical issues are cleanly escalated to L2/seniors with full notes.',
        summaryMr:
          'L1 हेल्पडेस्क टीम साध्या समस्या लगेच सोडवते (पासवर्ड रीसेट, स्टेटस चेक). कठीण तांत्रिक समस्या पूर्ण नोंदींसह L2/वरिष्ठांकडे पाठवल्या जातात.',
      },
    ],
  },
  {
    id: 'ites_m10',
    number: 10,
    title: 'Integrated Voice/Non-Voice Simulation & Assessment',
    hours: 20,
    stream: 'ITES',
    subModules: [
      {
        id: '10.1',
        title: 'Voice process simulation: practising complete customer-call scenarios',
        summaryEn:
          'Run a full realistic mock call from greeting to call wrap-up notes without reading scripts blindly. Focus on calm tone, clarity, and accuracy.',
        summaryMr:
          'अभिवादनापासून ते कॉलच्या नोंदींपर्यंत संपूर्ण खऱ्यासारख्या कॉलचा सराव करा. शांत आवाज, स्पष्ट उच्चार आणि अचूक माहितीवर लक्ष द्या.',
      },
      {
        id: '10.2',
        title: 'Non-voice process simulation: completing sample email, chat and ticket tasks',
        summaryEn:
          'Handle timed email replies, live chat messages, and ticket logging back-to-back—just like a real BPO shift!',
        summaryMr:
          'खऱ्या ऑफिस शिफ्टप्रमाणे दिलेल्या वेळेत ईमेल उत्तरे, चॅट संदेश आणि तिकीट अपडेट करण्याचा एकत्र सराव करा.',
      },
      {
        id: '10.3',
        title: 'Email writing test: assessing clarity, grammar, tone and structure',
        summaryEn:
          'Write a clean formal email under exam conditions checked for Subject line, polite tone, grammar, spelling, and complete answer.',
        summaryMr:
          'परीक्षेत स्पष्ट विषय, नम्र भाषा, योग्य व्याकरण, स्पेलिंग आणि पूर्ण उत्तरासह प्रोफेशनल ईमेल लिहून दाखवा.',
      },
      {
        id: '10.4',
        title: 'Typing test: checking typing speed and accuracy',
        summaryEn:
          'Final timed typing test measuring your real WPM speed and accuracy %. Stay relaxed, keep eyes on screen, and aim for 25+ WPM with 95% accuracy.',
        summaryMr:
          'अंतिम वेळेनुसार टायपिंग चाचणी. शांत राहा, स्क्रीनकडे पहा आणि ९५% अचूकतेसह २५+ WPM वेगाचे लक्ष्य ठेवा.',
      },
      {
        id: '10.5',
        title: 'Excel practical test: entering data, using formulas and preparing a simple report',
        summaryEn:
          'Build a clean sheet using sorting, SUM, AVERAGE, COUNT, percentage formulas, and a neat summary table ready for a manager.',
        summaryMr:
          'Excel मध्ये डेटा भरून Sort, SUM, AVERAGE, COUNT, टक्केवारी आणि स्वच्छ रिपोर्ट टेबल तयार करून दाखवा.',
      },
      {
        id: '10.6',
        title: 'CRM practical: entering records and updating customer interactions or tickets',
        summaryEn:
          'Demonstrate adding an Organisation, Contact, Lead/Interaction note, and closing a support ticket properly inside CRM.',
        summaryMr:
          'CRM मध्ये कंपनी, ग्राहक संपर्क, कॉल नोंद (Interaction) आणि तिकीट अपडेट/क्लोज करून दाखवा.',
      },
      {
        id: '10.7',
        title: 'Mock interviews: practising introductions and common entry-level interview questions',
        summaryEn:
          'Rehearse answers for "Tell me about yourself", "Why should we hire you?", and "Are you ready for shifts?" Carry your neat NLS Auto-CV!',
        summaryMr:
          '"तुमची ओळख करून द्या", "आम्ही तुम्हाला का निवडावे?" यांसारख्या मुलाखतीच्या प्रश्नांचा सराव करा. सोबत तुमचा NLS Auto-CV नक्की ठेवा.',
      },
      {
        id: '10.8',
        title: 'Final assessment: combined practical and knowledge-based evaluation',
        summaryEn:
          'Final exam combines MCQ theory + typing + Excel + Email/CRM practical + live voice call/viva to prove you are 100% job-ready.',
        summaryMr:
          'अंतिम परीक्षेत MCQ थेअरी + टायपिंग + Excel + ईमेल/CRM प्रॅक्टिकल + कॉल/व्हायवा यांचा समावेश असतो, ज्यामुळे तुम्ही जॉबसाठी तयार असल्याचे सिद्ध होते.',
      },
      {
        id: '10.9',
        title: 'Feedback and improvement plan: identifying strengths and next learning steps',
        summaryEn:
          'Review your trainer feedback, celebrate your biggest Day-1 to Final skill jumps, and pick 1–2 skills to keep practicing before your real placement interview.',
        summaryMr:
          'ट्रेनरचा फीडबॅक पहा, पहिल्या दिवसापासून आजपर्यंत झालेली प्रगती लक्षात घ्या आणि मुलाखतीपूर्वी सुधारण्यासारख्या १–२ कौशल्यांचा सराव सुरू ठेवा.',
      },
    ],
  },
];

export const DEFAULT_TIMETABLE: TimetableSlot[] = [
  // ITES Batch 1
  { id: 'tt_1', batchId: 'b_ites_1', day: 'Mon', timeRange: '09:30 – 11:00 AM', subject: 'Computer & Excel Lab', moduleTag: 'Mod 1–3', room: 'Lab A', trainer: "Priya Ma'am" },
  { id: 'tt_2', batchId: 'b_ites_1', day: 'Mon', timeRange: '11:15 – 12:30 PM', subject: 'Touch Typing + Speed Drill', moduleTag: 'Mod 2', room: 'Lab A', trainer: "Priya Ma'am" },
  { id: 'tt_3', batchId: 'b_ites_1', day: 'Mon', timeRange: '01:30 – 03:00 PM', subject: 'Spoken English & Duolingo Check', moduleTag: 'Mod 6', room: 'Room 1', trainer: "Priya Ma'am" },
  { id: 'tt_4', batchId: 'b_ites_1', day: 'Tue', timeRange: '09:30 – 11:30 AM', subject: 'Internet, Email & Cybersecurity', moduleTag: 'Mod 4–5', room: 'Lab A', trainer: "Priya Ma'am" },
  { id: 'tt_5', batchId: 'b_ites_1', day: 'Tue', timeRange: '12:00 – 02:30 PM', subject: 'Voice Process & Call Etiquette', moduleTag: 'Mod 7', room: 'Room 1', trainer: "Priya Ma'am" },
  { id: 'tt_6', batchId: 'b_ites_1', day: 'Wed', timeRange: '09:30 – 11:30 AM', subject: 'Non-Voice Email & Chat Practice', moduleTag: 'Mod 8', room: 'Lab A', trainer: "Priya Ma'am" },
  { id: 'tt_7', batchId: 'b_ites_1', day: 'Wed', timeRange: '12:00 – 02:30 PM', subject: 'CRM & L1 Helpdesk Workflows', moduleTag: 'Mod 9', room: 'Lab A', trainer: "Priya Ma'am" },
  { id: 'tt_8', batchId: 'b_ites_1', day: 'Thu', timeRange: '09:30 – 12:30 PM', subject: 'Mock Calls & Roleplay Studio', moduleTag: 'Mod 7 & 10', room: 'Room 1', trainer: "Priya Ma'am" },
  { id: 'tt_9', batchId: 'b_ites_1', day: 'Fri', timeRange: '09:30 – 12:30 PM', subject: 'Excel + Email Practical Test', moduleTag: 'Mod 10', room: 'Lab A', trainer: "Priya Ma'am" },
  { id: 'tt_10', batchId: 'b_ites_1', day: 'Fri', timeRange: '01:30 – 03:30 PM', subject: 'Placement Mock Interviews', moduleTag: 'Mod 10', room: 'Hall', trainer: "Priya Ma'am" },
  { id: 'tt_11', batchId: 'b_ites_1', day: 'Sat', timeRange: '10:00 – 01:00 PM', subject: 'Revision, Weekly Test & Feedback', moduleTag: 'All', room: 'Lab A', trainer: "Priya Ma'am" },
  // Logistics Batch 1
  { id: 'tt_l1', batchId: 'b_log_1', day: 'Mon', timeRange: '09:30 – 12:00 PM', subject: 'Warehouse Ops & Safety PPE', moduleTag: 'Core 1', room: 'Mock Bay', trainer: 'Suresh Sir' },
  { id: 'tt_l2', batchId: 'b_log_1', day: 'Tue', timeRange: '09:30 – 12:00 PM', subject: 'FIFO / LIFO & Inventory Tracking', moduleTag: 'Core 2', room: 'Mock Bay', trainer: 'Suresh Sir' },
  { id: 'tt_l3', batchId: 'b_log_1', day: 'Wed', timeRange: '09:30 – 12:00 PM', subject: 'Barcode Scanner & GRN Entry', moduleTag: 'Core 3', room: 'Lab B', trainer: 'Suresh Sir' },
  { id: 'tt_l4', batchId: 'b_log_1', day: 'Thu', timeRange: '09:30 – 12:00 PM', subject: 'Supply Chain & Dispatch Practice', moduleTag: 'Core 4', room: 'Mock Bay', trainer: 'Suresh Sir' },
  { id: 'tt_l5', batchId: 'b_log_1', day: 'Fri', timeRange: '09:30 – 01:00 PM', subject: 'English Comm & Mock Interviews', moduleTag: 'Core 5', room: 'Room 2', trainer: 'Suresh Sir' },
];

export const DEFAULT_PAPER_PATTERN: PaperPatternSection[] = [
  {
    id: 'pp_1',
    stream: 'ITES',
    part: 'Part A — Theory & Basics (MCQ)',
    marks: 25,
    duration: '30 min',
    questionType: '25 Multiple Choice Questions (1 mark each)',
    topics: 'Modules 1, 4, 5 & 9 — Computers, Internet, Cybersecurity, UPI & CRM',
  },
  {
    id: 'pp_2',
    stream: 'ITES',
    part: 'Part B — Typing Speed & Accuracy Test',
    marks: 15,
    duration: '10 min',
    questionType: 'Live English paragraph typing (Target: 25+ WPM, 95% accuracy)',
    topics: 'Module 2 — Home-row, Touch Typing & Error-free Data Entry',
  },
  {
    id: 'pp_3',
    stream: 'ITES',
    part: 'Part C — Excel & Email Writing Practical',
    marks: 30,
    duration: '45 min',
    questionType: '1 Excel Report (15m) + 1 Formal Customer Email (15m)',
    topics: 'Modules 3 & 8 — SUM/AVERAGE/COUNT, %, Sort, Subject, Tone & Clarity',
  },
  {
    id: 'pp_4',
    stream: 'ITES',
    part: 'Part D — Voice Call, CRM & Mock Interview',
    marks: 30,
    duration: '20 min',
    questionType: '1 Live Mock Call (15m) + Self-Intro & HR Viva (15m)',
    topics: 'Modules 6, 7, 9 & 10 — Greeting, Active Listening, Ticket Note & Interview',
  },
  {
    id: 'pp_l1',
    stream: 'Logistics',
    part: 'Part A — Warehouse & Safety MCQ',
    marks: 30,
    duration: '30 min',
    questionType: '30 Multiple Choice Questions',
    topics: 'PPE, Safety Signs, FIFO/LIFO, GRN, SKU & Dispatch Basics',
  },
  {
    id: 'pp_l2',
    stream: 'Logistics',
    part: 'Part B — Rack Sorting & Scanner Practical',
    marks: 40,
    duration: '45 min',
    questionType: 'Hands-on Mock Bay Task',
    topics: 'Pallet stacking, picking slip matching & barcode verification',
  },
  {
    id: 'pp_l3',
    stream: 'Logistics',
    part: 'Part C — Oral Viva & Communication',
    marks: 30,
    duration: '15 min',
    questionType: '1-on-1 Interview & Safety Checklist Viva',
    topics: 'Workplace English, Reporting & Interview Readiness',
  },
];

export const DEFAULT_LOGISTICS_SYLLABUS: SyllabusModule[] = [
  {
    id: 'log_m1',
    number: 1,
    title: 'Warehouse Operations & Safety Protocols',
    hours: 20,
    stream: 'Logistics',
    subModules: [
      {
        id: 'L1.1',
        title: 'PPE & safety gear: shoes, vest, helmet and gloves',
        summaryEn: 'Personal Protective Equipment (PPE) keeps you safe inside a warehouse. Always wear safety shoes, bright vest, and gloves before entering active rack bays.',
        summaryMr: 'PPE म्हणजे स्वतःच्या सुरक्षेची साधने. गोदामात काम करताना नेहमी सेफ्टी शूज, चमकणारे जॅकेट (vest) आणि हातमोजे वापरा.',
      },
      {
        id: 'L1.2',
        title: 'FIFO vs LIFO stock sorting rules',
        summaryEn: 'FIFO (First-In, First-Out) ships the oldest goods first—mandatory for food and medicine so nothing expires. LIFO is used mainly for non-perishable bulk items.',
        summaryMr: 'FIFO म्हणजे आधी आलेला माल आधी बाहेर पाठवणे. अन्न व औषधांसाठी हा नियम अत्यंत आवश्यक आहे, त्यामुळे माल खराब होत नाही.',
      },
    ],
  },
];
