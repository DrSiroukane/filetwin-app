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
      browse: {
        views: {
          label: 'العرض',
          grid: 'شبكة',
          list: 'قائمة',
          details: 'تفاصيل',
          folders: 'مجلدات',
        },
        sort: {
          label: 'الترتيب حسب',
          size: 'الحجم',
          name: 'الاسم',
          date: 'التاريخ',
          folder: 'المجلد',
        },
        reverse: 'عكس الترتيب',
        filters: 'التصفية',
        kind: 'النوع',
        allKinds: 'كل الأنواع',
        year: 'السنة',
        allYears: 'كل السنوات',
        noDate: 'بلا تاريخ',
        clear: 'إلغاء التصفية',
        shown: (count: number, bytes: number) => `${files(count)}، ${f.bytes(bytes)}`,
      },
      coverage: {
        amount: (copied: number, all: number, bytes: number, allBytes: number) =>
          `${f.count(copied)} من ${files(all)} · ${f.bytes(bytes)} من ${f.bytes(allBytes)}`,
        probable: (count: number) =>
          `لم تُحتسب: ${files(count)} لها نسخة أخرى محتملة، وهي ليست نسخة مطابقة.`,
        identicalOnly: 'تُحتسب النسخ المطابقة فقط.',
      },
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
        promise:
          'لا يغيّر FileTwin ملفاتك أبدًا. لا يحذف إلا ما تختاره، إلى سلة المحذوفات، بعد أن يسألك.',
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
        saveForPhone: 'حفظ للهاتف',
        saveTable: 'حفظ كجدول',
        saved: (path: string) => `حُفظ باسم ${ltr(path)}`,
        savedForPhone: (path: string) =>
          `حُفظ باسم ${ltr(path)}. انسخه إلى هاتفك وافتحه في FileTwin هناك.`,
        showInFolder: 'إظهار في المجلد',
        selection: {
          check: (name: string) => `تحديد ${name}`,
          selected: (count: number, bytes: number) => `تم تحديد ${files(count)}، ${f.bytes(bytes)}`,
          move: 'نقل إلى سلة المحذوفات',
          clear: 'إلغاء التحديد',
          moved: (count: number) => `تم نقل ${files(count)} إلى سلة المحذوفات.`,
          failed: (count: number) => `تعذّر نقل ${files(count)}، فبقيت في مكانها.`,
        },
        columns: {
          name: 'الاسم',
          folder: 'المجلد',
          size: 'الحجم',
          date: 'تاريخ التعديل',
          note: {
            identical: 'النسخة',
            probable: 'النسخة المحتملة',
            'not-checked': 'السبب',
            'not-found': '',
          },
        },
        sharePhone: (percent: string) => `${percent} من ملفات الهاتف موجودة على هذا الحاسوب`,
        shareSide: (percent: string, side: string, other: string) =>
          `${percent} من ملفات الجانب ${side} موجودة في الجانب ${other}`,
        cloudOnly: 'في السحابة فقط، لذا لا تظهر صورة',
        grid: 'الملفات كصور',
        tree: 'الملفات حسب المجلد',
        moreInFolder: (shown: number, total: number) =>
          `يُعرض ${f.count(shown)} من ${files(total)} في هذا المجلد. ابحث للعثور على البقية.`,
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
        trash: {
          message: (count: number, bytes: number) =>
            `نقل ${files(count)} (${f.bytes(bytes)}) إلى سلة المحذوفات؟`,
          seen: (drives: string, date: string) =>
            `تحقق FileTwin الآن من أن نسخة مطابقة لكل منها ما زالت في ${drives}. قورنت في ${date}.`,
          restore: 'يمكنك استعادتها من سلة المحذوفات في ويندوز.',
          refused: (count: number) => `تبقى في مكانها (${files(count)}):`,
          reasons: {
            'not-identical': 'لا توجد نسخة مطابقة',
            'not-connected': 'قرصه غير متصل',
            'no-recycle-bin': 'على قرص بلا سلة محذوفات، حيث يكون الحذف نهائيًا',
            'cloud-only': 'في السحابة فقط',
            changed: 'تغيّر منذ المقارنة',
            'copy-gone': 'لم تعد نسخته هناك كما كانت',
          },
          more: (count: number) => `و${f.count(count)} غيرها`,
          button: 'نقل إلى سلة المحذوفات',
          none: 'لا يمكن نقل أي من هذه الملفات إلى سلة المحذوفات.',
        },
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
            'لا يغيّر أي ملف ولا ينقله أبدًا. لا يحذف إلا الملفات المطابقة التي تختارها، إلى سلة المحذوفات، بعد أن يسألك.',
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
    phone: {
      tabs: {
        label: 'الأقسام',
        home: 'الرئيسية',
        results: 'النتائج',
        space: 'المساحة',
        settings: 'الإعدادات',
      },
      home: {
        title: 'الصور والفيديوهات',
        photos: (count: number) => `الصور، ${files(count)}`,
        videos: (count: number) => `الفيديوهات، ${files(count)}`,
        free: 'المساحة الحرة في الهاتف',
        freeValue: (free: number, total: number) => `${f.bytes(free)} من ${f.bytes(total)}`,
        notIncluded: 'لا تُحتسب التطبيقات والمستندات وملفات النظام.',
        summaryTitle: 'موجود على حاسوبك',
        share: 'من صورك وفيديوهاتك',
        shareLabel: (percent: string) => `${percent} من صورك وفيديوهاتك موجودة على حاسوبك`,
        noResults: 'افحص، ثم أرسل التقرير إلى حاسوبك، ثم افتح نتائجه هنا لترى ما هو موجود عليه.',
        seeResults: 'عرض النتائج',
        step: (n: number) => `الخطوة ${f.count(n)}`,
      },
      access: {
        title: 'اسمح لـ FileTwin برؤية صورك وفيديوهاتك',
        why: 'يسردها FileTwin ويحسب بصمة لكل منها، ليعرف حاسوبك أيّها لديه بالفعل.',
        locations:
          'ويطلب أيضًا المواقع المحفوظة فيها، وإلا أخفى Android ذلك الجزء من كل ملف، فتصبح البصمة خاطئة. لا تُوضع المواقع أبدًا في أي تقرير.',
        never:
          'لا يغيّر ملفاتك أبدًا. لا يحذف إلا ما تختاره، إلى سلة المحذوفات، بعد أن يسألك. ولا يغادر أي شيء هاتفك من تلقاء نفسه.',
        choose: 'اختيار الوصول',
        locationTitle: 'موقع الصور معطّل',
        locationWhy:
          'من دونه، يزيل Android الموقع من صورك وفيديوهاتك عندما يقرؤها تطبيق. فتصبح البصمة خاطئة، وتبدو الملفات التي نسختها بالفعل مفقودة.',
        locationNever: 'لا يستخدم FileTwin موقعك، ولا يضعه أبدًا في أي تقرير.',
        allowLocation: 'السماح بموقع الصور',
        blocked: 'لم يعد Android يطرح هذا السؤال. افتح «الأذونات» في الإعدادات.',
        openSettings: 'فتح الإعدادات',
      },
      scan: {
        listing: 'جارٍ سرد صورك وفيديوهاتك…',
        progress: (done: number, total: number, bytesDone: number, bytesTotal: number) =>
          `${f.count(done)} من ${files(total)}، ${f.bytes(bytesDone)} من ${f.bytes(bytesTotal)}`,
        cooling: 'الهاتف ساخن جدًا. سيستمر الفحص عندما يبرد.',
        leave:
          'يمكنك مغادرة التطبيق أو إطفاء الشاشة. إذا توقف الفحص، يمكنك متابعته لاحقًا دون البدء من جديد.',
        scanning: 'جارٍ الفحص',
        stop: 'إيقاف',
        title: 'الفحص',
        last: 'آخر فحص',
        ready: 'جاهزة للمقارنة',
        pending: 'متبقية للقراءة',
        partial: 'لا يشمل هذا الفحص سوى الصور والفيديوهات التي اخترتها لـ FileTwin.',
        first: 'يقرأ الفحص الأول كل صورة وفيديو مرة واحدة. ولا تقرأ الفحوص التالية إلا الجديدة.',
        failed: (reason: string) => `فشل الفحص: ${reason}`,
        start: 'بدء الفحص',
        again: 'افحص من جديد',
        continue: 'متابعة الفحص',
        readAgain: 'إعادة قراءة كل الملفات',
        unread: {
          'original-unavailable': 'أخفى Android جزءًا من الملف، لأن الوصول إلى الموقع معطّل',
          'changed-during-read': 'تغيّر أثناء قراءته',
          'permission-denied': 'رفض Android الوصول',
          'read-error': 'تعذّر فتحه',
          empty: 'ملف فارغ',
          other: 'تعذّرت قراءته',
        },
        stopped: {
          'low-battery': 'لم يكتمل الفحص الأخير لأن البطارية كانت منخفضة. اشحن الهاتف وتابع.',
          'time-limit': 'لم يكتمل الفحص الأخير لأن Android يحدّ من العمل في الخلفية. تابعه الآن.',
          other: 'لم يكتمل الفحص الأخير.',
        },
      },
      report: {
        title: 'التقرير',
        send: 'أرسل التقرير إلى حاسوبك لتعرف أيّ الملفات لديه بالفعل.',
        contains:
          'يحتوي على الأسماء والمجلدات والأحجام والتواريخ والبصمات، دون أي صور أو مواقع. يمكن لشخص لديه الملف نفسه أن يعرف من بصمته أنه لديك أيضًا، لذا لا تشارك التقرير إلا مع أشخاص تثق بهم.',
        incomplete: 'لم يكتمل الفحص، لذا سيُعلَّم التقرير على أنه غير مكتمل.',
        failed: (reason: string) => `تعذّر إنشاء التقرير: ${reason}`,
        save: 'حفظ في التنزيلات',
        share: 'مشاركة',
        shareTitle: 'مشاركة التقرير',
        saved: (path: string) => `حُفظ باسم ${ltr(path)}`,
      },
      resultsCard: {
        title: 'النتائج من حاسوبك',
        compared: 'قُورن في',
        inResults: 'في النتائج',
        show: 'عرض النتائج',
        how: 'في FileTwin على الحاسوب، اختر «حفظ للهاتف». انسخ ذلك الملف إلى هذا الهاتف، ثم افتحه هنا.',
        opening: 'جارٍ فتح النتائج…',
        openNewer: 'فتح نتائج أحدث',
        open: 'فتح النتائج',
      },
      results: {
        title: 'النتائج',
        groups: {
          identical: 'مطابق',
          probable: 'على الأرجح',
          'not-found': 'غير موجود',
          'not-checked': 'لم يُتحقق منه',
          changed: 'تغيّر',
        },
        explanations: {
          identical:
            'كان المحتوى نفسه على حاسوبك عند البحث. تأكد من أن النسخة ما زالت هناك قبل أن تزيل أي شيء.',
          probable:
            'ليس مطابقًا، لكنه على الأرجح نسخة أخرى على الحاسوب، مثل نسخة مصغّرة. افتحها على الحاسوب وقارن قبل أن تزيل أي شيء.',
          'not-found': 'لم يوجد ملف بنفس المحتوى في المجلدات التي بُحث فيها.',
          'not-checked':
            'تعذّر على FileTwin معرفة ما إذا كانت هذه الملفات على الحاسوب. المس أحدها لمعرفة السبب.',
          changed: 'تغيّر بعد الفحص، لذا لم تعد النتائج تنطبق عليه. افحص وقارن من جديد.',
        },
        compared: (when: string, scanned: string) => `قُورن في ${when}، مع فحص للهاتف من ${scanned}`,
        incomplete: 'لم يُبحث في بعض مجلدات الحاسوب بالكامل.',
        otherPhone: (device: string) =>
          `لا يوجد أي من هذه الملفات على هذا الهاتف. النتائج تخص: ${device}.`,
        missing: (count: number) =>
          `${files(count)} من النتائج لم تعد على هذا الهاتف، أو ليست مشاركة مع FileTwin.`,
        search: 'ابحث في الأسماء والمجلدات',
        kinds: { photos: 'الصور', videos: 'الفيديوهات' },
        item: (name: string, size: number, date: string) => `${name}، ${f.bytes(size)}، ${date}`,
        allFolders: 'كل المجلدات',
        folder: (name: string, count: number, bytes: number) =>
          `${name}: ${files(count)}، ${f.bytes(bytes)}`,
        noAccess: 'ليس لدى FileTwin وصول إلى صورك وفيديوهاتك.',
        noFiles: 'لا توجد ملفات',
        tab: (label: string, count: number) => `${label}: ${files(count)}`,
        suggestion: (clues: string, size: number, date: string) =>
          `${clues}. ${f.bytes(size)} على الحاسوب، شوهد في ${date}`,
        saidSame: 'على الحاسوب، قلت إنه نفس الملف.',
        seen: (drive: string, date: string) => `${drive}، شوهد في ${date}`,
        openGallery: 'فتح في المعرض',
        drag: 'اسحب للأسفل للإغلاق',
        reasons: {
          'empty-file': 'الملف فارغ',
          'phone-file-unread': 'تعذّر على FileTwin قراءة هذا الملف أثناء الفحص',
          'different-algorithm': 'تعذّر على التطبيقين مقارنة هذا الملف. حدّث كليهما',
          'computer-files-unread': 'تعذّرت قراءة نسخة محتملة على الحاسوب',
          'scan-incomplete': 'لم يُبحث في جزء من المجلدات المختارة',
          'newer-version': 'استخدم الحاسوب إصدارًا أحدث من FileTwin. حدّث هذا التطبيق',
          other: 'تعذّرت مقارنة هذا الملف',
        },
        damaged: 'هذا الملف تالف، أو ليس من FileTwin. يُرجى نسخه من الحاسوب مرة أخرى.',
        newer: 'أُنشئ هذا الملف بإصدار أحدث من FileTwin. يُرجى تحديث هذا التطبيق.',
        notResults: 'هذا ليس ملف نتائج. على الحاسوب، اختر «حفظ للهاتف» في FileTwin.',
        notOpened:
          'لم يُسمح لـ FileTwin بفتح هذا الملف. في FileTwin، المس «فتح النتائج» واختره هناك.',
      },
      trash: {
        title: 'سلة المحذوفات',
        intro:
          'الصور والفيديوهات في سلة محذوفات أندرويد. حدّدها لاستعادتها أو حذفها نهائيًا. يحذفها أندرويد نهائيًا عند انتهاء مدتها.',
        empty: 'سلة المحذوفات فارغة.',
        daysLeft: (days: number) =>
          days < 1
            ? 'يُحذف نهائيًا اليوم'
            : f.plural(days, {
                zero: `بقي ${f.count(days)} يوم`,
                one: 'بقي يوم واحد',
                two: 'بقي يومان',
                few: `بقيت ${f.count(days)} أيام`,
                many: `بقي ${f.count(days)} يومًا`,
                other: `بقي ${f.count(days)} يوم`,
              }),
        move: 'نقل إلى سلة المحذوفات',
        moveTitle: 'النقل إلى سلة المحذوفات؟',
        moveMessage: (name: string, size: number) =>
          `ينتقل ${name} (${f.bytes(size)}) إلى سلة محذوفات أندرويد. يمكنك استعادته منها خلال 30 يومًا.`,
        seen: (drive: string, date: string) => `كانت هناك نسخة مطابقة على ${drive} في ${date}.`,
        old: (days: number) =>
          `عمر هذه النتائج ${f.count(days)} يومًا. تحقق على الحاسوب من أن النسخة ما زالت هناك.`,
        moveButton: 'نقل',
        moved: 'نُقل إلى سلة المحذوفات.',
        changed: 'تغيّر هذا الملف منذ الفحص، لذا لم يُنقل إلى سلة المحذوفات.',
        restoreTitle: 'استعادة هذا الملف؟',
        restoreMessage: (name: string) => `يعود ${name} إلى مجلده وإلى المعرض.`,
        restore: 'استعادة',
        restored: 'تمت الاستعادة.',
        selected: (count: number, bytes: number) => `تم تحديد ${files(count)}، ${f.bytes(bytes)}`,
        selectAll: 'تحديد الكل',
        endSelection: 'إنهاء التحديد',
        moveManyMessage: (count: number, bytes: number) =>
          `ينتقل ${files(count)} (${f.bytes(bytes)}) إلى سلة محذوفات أندرويد. يمكنك استعادتها منها خلال 30 يومًا.`,
        seenMany: (drives: string, date: string) =>
          `كانت نسخها المطابقة على ${drives}. شوهدت أقدمها في ${date}.`,
        movedMany: (count: number) => `تم نقل ${files(count)} إلى سلة المحذوفات.`,
        leftOut: (count: number, names: string) =>
          `تغيّرت منذ الفحص فلم تُنقل (${files(count)}): ${names}`,
        restoreManyTitle: (count: number) => `استعادة ${files(count)}؟`,
        restoreManyMessage: 'تعود إلى مجلداتها وإلى المعرض.',
        restoredMany: (count: number) => `تمت استعادة ${files(count)}.`,
        deleteTitle: 'الحذف نهائيًا؟',
        deleteMessage: (count: number, bytes: number) =>
          `سيُحذف ${files(count)} (${f.bytes(bytes)}) نهائيًا. لا يمكن التراجع عن ذلك.`,
        deleteButton: 'حذف نهائي',
        deleted: (count: number) => `تم حذف ${files(count)} نهائيًا.`,
      },
      overview: {
        title: 'ما يشغل المساحة',
        intro: 'الصور والفيديوهات فقط. المس ملفًا لفتحه في المعرض.',
        tabs: { largest: 'الأكبر', folders: 'المجلدات', years: 'السنوات' },
        mainFolder: 'المجلد الرئيسي',
        smaller: (count: number) =>
          f.plural(count, {
            one: 'ومجلد واحد أصغر',
            two: 'ومجلدان أصغر',
            few: `و${f.count(count)} مجلدات أصغر`,
            many: `و${f.count(count)} مجلدًا أصغر`,
            other: `و${f.count(count)} مجلد أصغر`,
          }),
        none: 'لا توجد صور ولا فيديوهات',
        bar: (label: string, count: number, bytes: number) =>
          `${label}: ${files(count)}، ${f.bytes(bytes)}`,
        video: 'فيديو',
        results: {
          identical: 'نسخة مطابقة على الحاسوب',
          probable: 'على الأرجح نسخة أخرى على الحاسوب',
          'not-found': 'غير موجود على الحاسوب',
          'not-checked': 'لم يُتحقق منه على الحاسوب',
        },
      },
      settings: {
        title: 'الإعدادات',
        appearanceNote: 'الوضع التلقائي يتبع السمة الداكنة في Android.',
        languageNote: 'اللغة التلقائية تتبع لغة Android.',
        restartTitle: 'إعادة تشغيل FileTwin؟',
        restartMessage:
          'تُقرأ العربية من اليمين إلى اليسار، لذا يُعاد تشغيل FileTwin لتغيير اتجاه الشاشة.',
        restart: 'إعادة التشغيل',
        whileScanning: 'يمكن تغيير اللغة عند انتهاء الفحص.',
        permissions: {
          title: 'الأذونات',
          photos: 'الصور والفيديوهات',
          locations: 'مواقع الصور',
          notifications: 'الإشعارات',
          access: { full: 'كلها', partial: 'بعضها فقط', none: 'غير مسموح' },
          allowed: 'مسموح',
          notAllowed: 'غير مسموح',
          on: 'مفعّلة',
          off: 'معطّلة',
          why: 'يحتاج FileTwin إلى الصور والفيديوهات الأصلية، بمواقعها، ليقرأها بدقة. لا توضع المواقع أبدًا في أي تقرير. تُظهر الإشعارات فحصًا يستمر في الخلفية.',
          openSettings: 'فتح إعدادات Android',
          turnOn: 'تفعيل الإشعارات',
        },
        saved: {
          title: 'البيانات المحفوظة',
          intro: 'يتذكر FileTwin ما قرأه، فلا يقرأ الفحص التالي إلا الملفات الجديدة والمعدّلة.',
          files: 'الملفات المعروفة',
          filesValue: (known: number, read: number) =>
            `${f.count(known)}، قُرئ منها ${f.count(read)}`,
          size: 'حجم ما قُرئ',
          results: 'النتائج من الحاسوب',
          temporary: 'الملفات المؤقتة',
          none: 'لا يوجد',
          forgetFiles: 'نسيان الملفات المقروءة',
          forgetFilesTitle: 'نسيان الملفات التي قرأها FileTwin؟',
          forgetFilesMessage:
            'سيعيد الفحص التالي قراءة كل صورة وفيديو، وقد يستغرق ذلك وقتًا. لا تتغير صورك وفيديوهاتك.',
          forget: 'نسيان',
          forgetFilesDone: 'نسي FileTwin الملفات التي قرأها.',
          removeResults: 'إزالة نتائج الحاسوب',
          removeResultsTitle: 'إزالة نتائج الحاسوب؟',
          removeResultsMessage: 'يمكنك فتحها من جديد من الملف الذي حفظه الحاسوب.',
          remove: 'إزالة',
          removeResultsDone: 'أُزيلت نتائج الحاسوب.',
          clearTemporary: 'مسح الملفات المؤقتة',
          clearTemporaryTitle: 'مسح الملفات المؤقتة؟',
          clearTemporaryMessage:
            'تُزال نسخ التقارير المُعدّة للحفظ أو المشاركة. تبقى التقارير المحفوظة في التنزيلات.',
          clear: 'مسح',
          clearTemporaryDone: 'مُسحت الملفات المؤقتة.',
          note: 'كل إجراء يسأل أولًا. لا يغيّر أيٌّ منها صورك وفيديوهاتك.',
        },
        about: {
          title: 'حول FileTwin',
          version: 'الإصدار',
          text: 'يجد FileTwin أيّ صورك وفيديوهاتك موجودة بالفعل على حاسوبك. لا يغيّر أي ملف ولا ينقله أبدًا، ولا يحذف إلا الملفات المطابقة التي تختارها، إلى سلة المحذوفات، بعد أن يسألك.',
          offline:
            'ليس لديه وصول إلى الإنترنت. لا يغادر التقرير أو ملف النتائج الهاتف إلا عندما تحفظه أو تشاركه.',
        },
        licences: {
          title: 'التراخيص',
          intro: (count: number) =>
            `بُني FileTwin بـ ${f.count(count)} من المكتبات والمكوّنات. يمكن قراءة تراخيصها هنا.`,
          show: 'عرض التراخيص',
        },
        help: {
          title: 'المساعدة',
          intro:
            'للإبلاغ عن مشكلة، شارك هذه التفاصيل مع رسالتك. تحتوي على الإصدارات والأعداد، دون أي اسم ملف أو مجلد.',
          share: 'مشاركة التفاصيل التقنية',
        },
      },
      errors: {
        noAccess: 'ليس لدى FileTwin وصول إلى صورك وفيديوهاتك.',
        nothingScanned: 'لم يُفحص شيء بعد.',
        running: 'هناك فحص جارٍ.',
        cannotOpen: 'تعذّر على Android فتح الملف.',
        cannotCreate: 'تعذّر على Android إنشاء الملف.',
        tooLarge: 'الملف كبير جدًا.',
        cannotSaveResults: 'تعذّر حفظ النتائج.',
        noList: 'لم يقدّم Android قائمة الصور والفيديوهات.',
        noFile: 'لم يقدّم Android أي ملف.',
      },
    },
  };
};
