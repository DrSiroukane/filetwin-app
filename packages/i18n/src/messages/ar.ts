import { ltr } from '../direction';
import type { Format } from '../format';
import type { Messages } from './en';

/** Modern Standard Arabic. Counts follow Arabic's six forms. */
export const ar = (f: Format): Messages => {
  const files = (n: number) =>
    f.plural(n, {
      zero: `${f.count(n)} ملف`,
      one: 'ملف واحد',
      two: 'ملفان',
      few: `${f.count(n)} ملفات`,
      many: `${f.count(n)} ملفًا`,
      other: `${f.count(n)} ملف`,
    });
  return {
    common: {
      results: {
        identical: 'مطابق',
        probable: 'على الأرجح نفس الملف',
        'not-found': 'غير موجود',
        'not-checked': 'لم يُتحقق منه',
      },
      clues: {
        'capture-time': 'نفس وقت التصوير',
        'recording-time': 'نفس وقت التسجيل',
        proportions: 'نفس الأبعاد',
        duration: 'نفس المدة',
        name: 'نفس الاسم',
        'modified-time': 'نفس تاريخ التعديل',
      },
      files,
      age(days: number) {
        if (days < 1) return 'اليوم';
        if (days < 60) {
          const n = days;
          return f.plural(n, {
            one: 'منذ يوم واحد',
            two: 'منذ يومين',
            few: `منذ ${f.count(n)} أيام`,
            many: `منذ ${f.count(n)} يومًا`,
            other: `منذ ${f.count(n)} يوم`,
          });
        }
        if (days < 730) {
          const n = Math.floor(days / 30);
          return f.plural(n, {
            one: 'منذ شهر واحد',
            two: 'منذ شهرين',
            few: `منذ ${f.count(n)} أشهر`,
            many: `منذ ${f.count(n)} شهرًا`,
            other: `منذ ${f.count(n)} شهر`,
          });
        }
        const n = Math.floor(days / 365);
        return f.plural(n, {
          one: 'منذ سنة واحدة',
          two: 'منذ سنتين',
          few: `منذ ${f.count(n)} سنوات`,
          many: `منذ ${f.count(n)} سنة`,
          other: `منذ ${f.count(n)} سنة`,
        });
      },
      back: 'رجوع',
      close: 'إغلاق',
      cancel: 'إلغاء',
      appearance: { title: 'المظهر', auto: 'تلقائي', light: 'فاتح', dark: 'داكن' },
      language: { title: 'اللغة', auto: 'تلقائية' },
      listSeparator: '، ',
      sides: { a: 'أ', b: 'ب' },
    },
    desktop: {
      modes: { label: 'ما الذي تقارنه', phone: 'الهاتف والحاسوب', folders: 'مجلدان' },
      kinds: {
        images: 'الصور',
        videos: 'الفيديوهات',
        audio: 'الصوت',
        documents: 'المستندات',
        archives: 'الأرشيفات',
        other: 'ملفات أخرى',
      },
      drives: { local: 'قرص محلي', removable: 'قرص قابل للإزالة' },
      setup: {
        reportTitle: '1. تقرير الهاتف',
        reportEmpty:
          'احفظ تقريرًا في FileTwin على هاتفك، وانسخه إلى هنا، ثم افتحه. يمكنك أيضًا إفلاته على هذه النافذة.',
        openReport: 'فتح التقرير',
        openAnother: 'فتح تقرير آخر',
        reportSize: (count: number, bytes: number) => `${files(count)}، ${f.bytes(bytes)}`,
        scanned: (date: string, age: string) => `فُحص في ${date} (${age})`,
        old: 'هذا التقرير قديم. ربما تغيّرت ملفات الهاتف منذ ذلك الحين.',
        incomplete: 'لم يكتمل فحص الهاتف.',
        partial: 'لا يشمل هذا التقرير سوى الصور والفيديوهات المشاركة مع FileTwin.',
        searchTitle: '2. أين يُبحث',
        searchEmpty: 'اختر المجلدات أو الأقراص التي تحفظ فيها النسخ.',
        sideTitle: (number: number, side: string) => `${number}. الجانب ${side}`,
        sideAEmpty: 'اختر مجلدًا أو قرصًا، مثل الذي تنسخ منه الملفات.',
        sideBEmpty: 'اختر المكان الذي قد توجد فيه النسخ، مثل قرص USB أو نسخة احتياطية.',
        kindsTitle: '3. أنواع الملفات المطلوب التحقق منها',
        kindsNote: 'يُعثر على النسخ مهما كان نوعها، حتى لو كان امتدادها مختلفًا.',
        addFolder: 'إضافة مجلد أو قرص',
        remove: 'إزالة',
        removeFolder: (path: string) => `إزالة ${ltr(path)}`,
        searched: (age: string, complete: boolean) =>
          `بُحث فيه ${age}${complete ? '' : '، ليس بالكامل'}`,
        notSearched: 'لم يُبحث فيه بعد',
        leftOut: (path: string, side: string) => `${ltr(path)} في الجانب ${side}، لذا استُبعد هنا.`,
        notConnectedUsing: (date: string) => `غير متصل. يُستخدم البحث الذي جرى في ${date}.`,
        notConnected: 'غير متصل. صِله للبحث فيه.',
        compare: 'قارن',
        compareAgain: 'قارن من جديد',
        readAgain: 'قارن مع إعادة قراءة كل الملفات',
        readAgainHint: 'عادةً لا تُعاد قراءة الملفات التي تبدو دون تغيير.',
        promise: 'لا يغيّر FileTwin ملفاتك ولا يحذفها أبدًا.',
        settings: 'الإعدادات',
      },
      results: {
        explanations: {
          'not-found': 'لا يوجد ملف بنفس المحتوى في المجلدات التي بحثت فيها.',
          probable:
            'ليس مطابقًا، لكنه على الأرجح نسخة أخرى، مثل نسخة مصغّرة صنعها تطبيق مراسلة. قارن بينهما، وحدّد إن كانا نفس الملف.',
          identical: 'يوجد ملف واحد على الأقل بنفس المحتوى تمامًا في المجلدات التي بحثت فيها.',
          'not-checked':
            'لا يستطيع FileTwin معرفة ما إذا كانت هذه الملفات على الحاسوب. اختر أحدها لمعرفة السبب.',
        },
        notCheckedOtherSide:
          'لا يستطيع FileTwin معرفة ما إذا كانت هذه الملفات في الجانب الآخر. اختر أحدها لمعرفة السبب.',
        listing: 'جارٍ البحث عن الملفات…',
        details: 'جارٍ البحث عن نسخ أخرى…',
        reading: 'جارٍ قراءة النسخ المحتملة…',
        readingDates: 'قراءة التواريخ',
        readingFiles: 'قراءة الملفات',
        found: (count: number) => `عُثر على ${files(count)}`,
        progress: (done: number, total: number) => `${f.count(done)} من ${files(total)}`,
        progressBytes: (done: number, total: number) => `${f.bytes(done)} من ${f.bytes(total)}`,
        detailsNote: 'تُقرأ التواريخ والأحجام فقط، مرة واحدة لكل صورة أو فيديو.',
        phoneNote: 'لا تُقرأ إلا الملفات التي لها نفس حجم ملف من الهاتف.',
        foldersNote: 'لا تُقرأ إلا الملفات التي يوجد حجمها في الجانبين.',
        stop: 'إيقاف',
        problems: (count: number) =>
          f.plural(count, {
            one: 'تعذّر فتح ملف أو مجلد واحد',
            two: 'تعذّر فتح ملفين أو مجلدين',
            few: `تعذّر فتح ${f.count(count)} ملفات أو مجلدات`,
            many: `تعذّر فتح ${f.count(count)} ملفًا أو مجلدًا`,
            other: `تعذّر فتح ${f.count(count)} ملف أو مجلد`,
          }),
        andOthers: 'وغيرها.',
        allFoundPhone: 'لكل ملف من الهاتف نسخة مطابقة في المجلدات التي بحثت فيها.',
        allFoundSide: (from: string, to: string) =>
          `لكل ملف جرى التحقق منه في الجانب ${from} نسخة مطابقة في الجانب ${to}.`,
        whose: 'ملفات أي جانب',
        filesFrom: (side: string) => `ملفات الجانب ${side}`,
        notOn: (count: number, side: string) => `غير موجودة في الجانب ${side}: ${f.count(count)}`,
        incomplete:
          'لم يُبحث في بعض المجلدات بالكامل، لذا صُنّفت الملفات التي ليس لها نسخة في «لم يُتحقق منه».',
        tabs: 'النتائج',
        searched: (folders: string[]) => `بُحث في: ${folders.map(ltr).join('، ')}`,
        search: 'ابحث في الأسماء والمجلدات',
        sortBy: 'الترتيب حسب',
        sort: { path: 'المجلد', size: 'الأكبر أولًا', date: 'الأحدث أولًا' },
        saveForPhone: 'حفظ للهاتف',
        saveTable: 'حفظ كجدول',
        saved: (path: string) => `حُفظ باسم ${ltr(path)}`,
        savedForPhone: (path: string) =>
          `حُفظ باسم ${ltr(path)}. انسخه إلى هاتفك وافتحه في FileTwin هناك.`,
        showInFolder: 'إظهار في المجلد',
        width: 'عرض التفاصيل',
        menu: {
          details: 'إظهار التفاصيل',
          show: 'إظهار في المستكشف',
          showCopy: 'إظهار النسخة في المستكشف',
          copyPath: 'نسخ المسار',
        },
        pathCopied: 'نُسخ المسار.',
        noMatch: 'لا يوجد ملف يطابق بحثك.',
        noFiles: 'لا توجد ملفات.',
        more: (count: number) => ` و${f.count(count)} غيرها`,
        phoneTitle: 'أيّ ملفات الهاتف موجودة بالفعل على هذا الحاسوب؟',
        noReport: 'ابدأ بفتح تقرير من هاتفك.',
        noSearch: 'اختر الآن أين يُبحث عن النسخ.',
        readyPhone: 'جاهز. اضغط على «قارن».',
        foldersTitle: 'أيّ ملفات مكانٍ موجودة بالفعل في المكان الآخر؟',
        noSideA: 'ابدأ باختيار مجلد أو قرص للجانب أ.',
        noSideB: 'اختر الآن مجلدًا أو قرصًا للجانب ب.',
        readyFolders: 'جاهز. اختر أنواع الملفات، ثم اضغط على «قارن».',
      },
      details: {
        region: 'تفاصيل الملف',
        onPhone: 'على الهاتف',
        onSide: (side: string) => `في الجانب ${side}`,
        size: 'الحجم',
        taken: 'التُقطت في',
        recorded: 'سُجّل في',
        modified: 'عُدّل في',
        pixels: 'الأبعاد بالبكسل',
        length: 'المدة',
        seconds: (seconds: number) =>
          `${new Intl.NumberFormat(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(seconds)} ث`,
        phone: 'الهاتف',
        thisFile: 'هذا الملف',
        side: (side: string) => `الجانب ${side}`,
        showThis: 'إظهار هذا الملف في المستكشف',
        show: 'إظهار في المستكشف',
        notConnected: 'القرص غير متصل.',
        notIdentical: 'هذه ليست نسخًا مطابقة. افتحها وقارن بينها قبل الاعتماد عليها.',
        identicalCopies: 'نسخ مطابقة',
        otherVersions: 'نسخ أخرى على الأرجح',
        possibleCopies: 'نسخ محتملة',
        seen: (drive: string, date: string) => `${drive}، شوهد في ${date}`,
        saidSame: 'قلت إنها نفس الصورة أو نفس الفيديو.',
        undo: 'تراجع',
        same: 'نفس الملف',
        notSame: 'ليس نفس الملف',
      },
      notes: {
        saidSame: (path: string) => `قلت إنه نفس الملف: ${ltr(path)}`,
        probably: (path: string) => `على الأرجح: ${ltr(path)}`,
      },
      reasons: {
        phone: {
          'original-unavailable': 'أخفى الهاتف جزءًا من هذا الملف. اسمح بموقع الصور وافحص من جديد',
          'not-reached': 'توقف فحص الهاتف قبل هذا الملف',
          'changed-during-read': 'تغيّر الملف أثناء فحص الهاتف',
          other: 'تعذّر على الهاتف قراءة هذا الملف',
        },
        computer: {
          'cloud-only': 'هذا الملف موجود في السحابة فقط. نزّله وقارن من جديد',
          'not-reached': 'توقف البحث قبل قراءة هذا الملف. قارن من جديد',
          'changed-during-read': 'تغيّر الملف أثناء قراءته. قارن من جديد',
          other: 'تعذّرت قراءة هذا الملف',
        },
        empty: 'الملف فارغ، فلا يوجد ما يُقارن',
        algorithm: 'أُنشئ التقرير بطريقة لا يستطيع هذا التطبيق مقارنتها',
        copyInCloud: (phone: boolean) =>
          `نسخة محتملة ${phone ? 'على هذا الحاسوب' : 'في الجانب الآخر'} موجودة في السحابة فقط. نزّلها وقارن من جديد`,
        copyUnread: (phone: boolean) =>
          `تعذّرت قراءة نسخة محتملة ${phone ? 'على هذا الحاسوب' : 'في الجانب الآخر'}`,
        incomplete: 'لم يُبحث في جزء من المجلدات المختارة',
      },
      table: {
        side: 'الجانب',
        file: 'الملف',
        phoneFile: 'ملف الهاتف',
        size: 'الحجم بالبايت',
        modified: 'تاريخ التعديل',
        result: 'النتيجة',
        reason: 'السبب',
        copies: 'النسخ',
      },
      errors: {
        network: 'اختر مجلدًا على هذا الحاسوب أو على قرص USB. مجلدات الشبكة غير مدعومة بعد.',
        included: (path: string) => `هذا المجلد مُضمَّن بالفعل في ${ltr(path)}.`,
        bothSides: (side: string) =>
          `هذا المجلد موجود بالفعل في الجانب ${side}. لا يمكن أن يكون مجلد في الجانبين معًا.`,
        openReport: 'افتح تقرير الهاتف أولًا.',
        addFolder: 'أضف مجلدًا أولًا.',
        addToSide: (side: string) => `أضف مجلدًا إلى الجانب ${side} أولًا.`,
        gone: 'لم يعد هذا الملف في النتائج.',
        nothingToExport: 'لا يوجد ما يُحفظ بعد.',
        onlyPhone: 'لا يمكن حفظ مقارنة للهاتف إلا إذا كانت مع هاتف.',
        running: 'هناك بحث جارٍ. أوقفه أولًا.',
        tooLarge: 'التقرير كبير جدًا.',
        newer: 'أُنشئ هذا التقرير بإصدار أحدث من FileTwin. يُرجى تحديث هذا التطبيق.',
        notReport: 'هذا الملف ليس تقرير FileTwin. يجب أن ينتهي اسمه بـ .filetwin.gz.',
        cannotOpen: 'تعذّر فتح هذا الملف.',
        damaged: 'هذا التقرير تالف أو لم يُنسخ بالكامل. يُرجى نسخه من الهاتف مرة أخرى.',
        newerData: 'حُفظت هذه البيانات بإصدار أحدث من FileTwin. يُرجى تحديث التطبيق.',
        driveNotConnected: 'قرص هذا الملف غير متصل.',
        scannerStopped: 'توقف البحث بشكل غير متوقع. يُرجى المحاولة مرة أخرى.',
      },
      dialogs: {
        clearing: {
          hashes: {
            message: 'نسيان الملفات التي قرأها FileTwin؟',
            detail:
              'ينسى FileTwin البصمات وتفاصيل الصور التي قرأها. سيعيد البحث التالي قراءة كل الملفات، وقد يستغرق ذلك وقتًا طويلًا على قرص كبير. تُمحى النتائج الحالية.\n\nلا تتغير ملفاتك.',
            button: 'نسيان الملفات المقروءة',
          },
          answers: {
            message: 'نسيان إجاباتك؟',
            detail:
              'تُنسى إجاباتك عن النسخ المحتملة، «نفس الملف» و«ليس نفس الملف». ستُقترح تلك الملفات من جديد.\n\nلا تتغير ملفاتك.',
            button: 'نسيان الإجابات',
          },
          report: {
            message: 'إزالة تقرير الهاتف؟',
            detail:
              'تُزال نسخة تقرير الهاتف التي يحتفظ بها FileTwin مع نتائجها. يبقى التقرير الذي حفظته في مكان آخر، ويمكنك فتحه من جديد.',
            button: 'إزالة التقرير',
          },
          everything: {
            message: 'نسيان كل شيء؟',
            detail:
              'تُنسى المجلدات والنتائج والإجابات وتقرير الهاتف وكل ما قرأه FileTwin، كما في أول تشغيل. يبقى المظهر واللغة.\n\nلا تتغير ملفاتك.',
            button: 'نسيان كل شيء',
          },
        },
        openReport: 'فتح تقرير هاتف',
        reports: 'تقارير FileTwin',
        allFiles: 'كل الملفات',
        chooseSearch: 'اختر مجلدًا أو قرصًا للبحث فيه',
        chooseSide: (side: string) => `اختر مجلدًا أو قرصًا للجانب ${side}`,
        privateMessage: 'سيحتوي الملف على معلومات خاصة',
        privateDetail:
          'يذكر أسماء ملفاتك ومجلداتها وأحجامها وتواريخها، على الهاتف وعلى هذا الحاسوب. لا تشاركه إلا مع أشخاص تثق بهم.',
        continue: 'متابعة',
        saveResults: 'حفظ النتائج',
        table: 'جدول لبرامج الجداول',
        results: 'نتائج FileTwin',
        tableName: (date: string) => `نتائج FileTwin ${date}.csv`,
      },
      settings: {
        title: 'الإعدادات',
        appearanceNote: 'الوضع التلقائي يتبع الوضع الفاتح أو الداكن في Windows.',
        languageNote: 'اللغة التلقائية تتبع لغة Windows.',
        saved: {
          title: 'البيانات المحفوظة',
          intro: 'يتذكر FileTwin ما قرأه، فلا يقرأ البحث التالي إلا الملفات الجديدة والمعدّلة.',
          size: 'الحجم على القرص',
          folders: 'المجلدات',
          files: 'الملفات المعروفة',
          filesValue: (known: number, read: number) =>
            `${f.count(known)}، قُرئ منها ${f.count(read)}`,
          answers: 'الإجابات عن النسخ المحتملة',
          report: 'تقرير الهاتف',
          reportSaved: 'محفوظ',
          none: 'لا يوجد',
          forgetFiles: 'نسيان الملفات المقروءة',
          forgetAnswers: 'نسيان الإجابات',
          removeReport: 'إزالة تقرير الهاتف',
          forgetEverything: 'نسيان كل شيء',
          note: 'كل إجراء يسأل أولًا. لا يغيّر أيٌّ منها ملفاتك ولا يحذفها.',
          done: {
            hashes: 'نسي FileTwin الملفات التي قرأها.',
            answers: 'نُسيت إجاباتك.',
            report: 'أُزيل تقرير الهاتف.',
            everything: 'نسي FileTwin كل شيء.',
          },
        },
        about: {
          title: 'حول FileTwin',
          version: (version: string) => `الإصدار ${ltr(version)}`,
          text: 'يجد FileTwin أيّ ملفاتك لها نسخة بالفعل: ملفات الهاتف على هذا الحاسوب، أو ملفات مجلد في مجلد آخر.',
          promises: [
            'يكتفي بالإبلاغ. لا يغيّر أي ملف ولا ينقله ولا يحذفه أبدًا.',
            'يعمل دون إنترنت. لا يغادر أي شيء يجده هذا الحاسوب من تلقاء نفسه.',
            'يقرأ كل ملف مرة واحدة، ويتذكره إلى أن يتغير.',
          ],
        },
        licences: {
          title: 'التراخيص',
          intro: 'بُني FileTwin بهذه المكتبات. تراخيصها أدناه.',
          chromium: 'إظهار تراخيص Chromium المضمَّن في Electron',
        },
        help: {
          title: 'المساعدة',
          intro:
            'للإبلاغ عن مشكلة، انسخ هذه التفاصيل والصقها في رسالتك. تحتوي على الإصدارات والأعداد، دون أي اسم ملف أو مجلد.',
          copy: 'نسخ التفاصيل التقنية',
          copied: 'نُسخت التفاصيل التقنية.',
        },
      },
      toastClose: 'إغلاق الرسالة',
    },
  };
};
