import { ltr } from '../direction';
import type { Format } from '../format';

/** English defines every text. French and Arabic must have each of them. */
export const en = (f: Format) => {
  const files = (n: number) =>
    f.plural(n, { one: `${f.count(n)} file`, other: `${f.count(n)} files` });
  const ago = (n: number, one: string, many: string) =>
    f.plural(n, { one: `${f.count(n)} ${one} ago`, other: `${f.count(n)} ${many} ago` });
  return {
    common: {
      results: {
        identical: 'Identical',
        probable: 'Probably the same',
        'not-found': 'Not found',
        'not-checked': 'Not checked',
      },
      clues: {
        'capture-time': 'Same capture time',
        'recording-time': 'Same recording time',
        proportions: 'Same proportions',
        duration: 'Same length',
        name: 'Same name',
        'modified-time': 'Same modified time',
      },
      files,
      /** How long ago, from a number of days. */
      age(days: number) {
        if (days < 1) return 'today';
        if (days < 60) return ago(days, 'day', 'days');
        if (days < 730) return ago(Math.floor(days / 30), 'month', 'months');
        return ago(Math.floor(days / 365), 'year', 'years');
      },
      back: 'Back',
      close: 'Close',
      cancel: 'Cancel',
      appearance: { title: 'Appearance', auto: 'Auto', light: 'Light', dark: 'Dark' },
      language: { title: 'Language', auto: 'Automatic' },
      listSeparator: ', ',
      sides: { a: 'A', b: 'B' },
    },
    desktop: {
      modes: { label: 'What to compare', phone: 'Phone and computer', folders: 'Two folders' },
      kinds: {
        images: 'Images',
        videos: 'Videos',
        audio: 'Audio',
        documents: 'Documents',
        archives: 'Archives',
        other: 'Other files',
      },
      drives: { local: 'Local disk', removable: 'Removable drive' },
      setup: {
        reportTitle: '1. Phone report',
        reportEmpty:
          'Save a report in FileTwin on your phone, copy it here, and open it. You can also drop it on this window.',
        openReport: 'Open report',
        openAnother: 'Open another report',
        reportSize: (count: number, bytes: number) => `${files(count)}, ${f.bytes(bytes)}`,
        scanned: (date: string, age: string) => `Scanned ${date} (${age})`,
        old: 'This report is old. Files on the phone may have changed since.',
        incomplete: "The phone scan didn't finish.",
        partial: 'This report covers only the photos and videos shared with FileTwin.',
        searchTitle: '2. Where to search',
        searchEmpty: 'Choose the folders or drives where you keep copies.',
        sideTitle: (number: number, side: string) => `${number}. Side ${side}`,
        sideAEmpty: 'Choose a folder or drive, such as the one you copy files from.',
        sideBEmpty: 'Choose where copies may be, such as a USB drive or a backup.',
        kindsTitle: '3. Kinds of files to check',
        kindsNote: 'Copies are found whatever their kind, even with another extension.',
        addFolder: 'Add folder or drive',
        remove: 'Remove',
        removeFolder: (path: string) => `Remove ${ltr(path)}`,
        searched: (age: string, complete: boolean) =>
          `Searched ${age}${complete ? '' : ', not completely'}`,
        notSearched: 'Not searched yet',
        leftOut: (path: string, side: string) =>
          `${ltr(path)} is on side ${side}, so it is left out here.`,
        notConnectedUsing: (date: string) => `Not connected. Using the search from ${date}.`,
        notConnected: 'Not connected. Connect it to search it.',
        compare: 'Compare',
        compareAgain: 'Compare again',
        readAgain: 'Compare and read every file again',
        readAgainHint: 'Normally, files that look unchanged are not read again.',
        promise: 'FileTwin never changes or deletes your files.',
        settings: 'Settings',
      },
      results: {
        explanations: {
          'not-found': 'No file with the same content is in the folders you searched.',
          probable:
            'Not identical, but probably another version, such as a smaller copy made by a messaging app. Compare them, and say whether they are the same.',
          identical:
            'At least one file with exactly the same content is in the folders you searched.',
          'not-checked':
            "FileTwin can't tell if these files are on the computer. Select one to see why.",
        },
        notCheckedOtherSide:
          "FileTwin can't tell if these files are on the other side. Select one to see why.",
        listing: 'Looking for files…',
        details: 'Looking for other versions…',
        reading: 'Reading possible copies…',
        readingDates: 'Reading dates',
        readingFiles: 'Reading files',
        found: (count: number) => `${files(count)} found`,
        progress: (done: number, total: number) => `${f.count(done)} of ${files(total)}`,
        progressBytes: (done: number, total: number) => `${f.bytes(done)} of ${f.bytes(total)}`,
        detailsNote: 'Only dates and sizes are read, once for each photo or video.',
        phoneNote: 'Only files with the same size as a phone file are read.',
        foldersNote: 'Only files whose size is on both sides are read.',
        stop: 'Stop',
        problems: (count: number) =>
          f.plural(count, {
            one: '1 file or folder could not be opened',
            other: `${f.count(count)} files or folders could not be opened`,
          }),
        andOthers: 'And others.',
        allFoundPhone: 'Every phone file has an identical copy in the folders you searched.',
        allFoundSide: (from: string, to: string) =>
          `Every checked file from side ${from} has an identical copy on side ${to}.`,
        whose: 'Whose files',
        filesFrom: (side: string) => `Files from side ${side}`,
        notOn: (count: number, side: string) => `${f.count(count)} not on side ${side}`,
        incomplete:
          'Some folders were not searched completely, so files without a copy are listed under "Not checked".',
        tabs: 'Results',
        searched: (folders: string[]) => `Searched: ${folders.map(ltr).join(', ')}`,
        search: 'Search names and folders',
        sortBy: 'Sort by',
        sort: { path: 'Folder', size: 'Largest first', date: 'Newest first' },
        saveForPhone: 'Save for phone',
        saveTable: 'Save as table',
        saved: (path: string) => `Saved as ${ltr(path)}`,
        savedForPhone: (path: string) =>
          `Saved as ${ltr(path)}. Copy it to your phone and open it in FileTwin there.`,
        showInFolder: 'Show in folder',
        width: 'Width of the details',
        menu: {
          details: 'Show details',
          show: 'Show in Explorer',
          showCopy: 'Show the copy in Explorer',
          copyPath: 'Copy path',
        },
        pathCopied: 'Path copied.',
        noMatch: 'No file matches your search.',
        noFiles: 'No files.',
        more: (count: number) => ` and ${f.count(count)} more`,
        phoneTitle: 'Which phone files are already on this computer?',
        noReport: 'Start by opening a report from your phone.',
        noSearch: 'Now choose where to search for copies.',
        readyPhone: 'Ready. Press Compare.',
        foldersTitle: 'Which files of one place are already in the other?',
        noSideA: 'Start by choosing a folder or drive for side A.',
        noSideB: 'Now choose a folder or drive for side B.',
        readyFolders: 'Ready. Choose the kinds of files, then press Compare.',
      },
      details: {
        region: 'File details',
        onPhone: 'On the phone',
        onSide: (side: string) => `On side ${side}`,
        size: 'Size',
        taken: 'Taken',
        recorded: 'Recorded',
        modified: 'Modified',
        pixels: 'Size in pixels',
        length: 'Length',
        seconds: (seconds: number) =>
          `${new Intl.NumberFormat(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(seconds)} s`,
        phone: 'Phone',
        thisFile: 'This file',
        side: (side: string) => `Side ${side}`,
        showThis: 'Show this file in Explorer',
        show: 'Show in Explorer',
        notConnected: 'The drive is not connected.',
        notIdentical:
          'These are not identical copies. Open them and compare before you rely on them.',
        identicalCopies: 'Identical copies',
        otherVersions: 'Probably other versions',
        possibleCopies: 'Possible copies',
        seen: (drive: string, date: string) => `${drive}, seen ${date}`,
        saidSame: 'You said it is the same photo or video.',
        undo: 'Undo',
        same: 'Same',
        notSame: 'Not the same',
      },
      notes: {
        saidSame: (path: string) => `You said it is the same: ${ltr(path)}`,
        probably: (path: string) => `Probably: ${ltr(path)}`,
      },
      reasons: {
        phone: {
          'original-unavailable':
            'The phone hid part of this file. Allow photo locations and scan again',
          'not-reached': 'The phone scan stopped before this file',
          'changed-during-read': 'The file changed during the phone scan',
          other: 'The phone could not read this file',
        },
        computer: {
          'cloud-only': 'This file is only in the cloud. Download it and compare again',
          'not-reached': 'The search stopped before this file was read. Compare again',
          'changed-during-read': 'The file changed while it was read. Compare again',
          other: 'This file could not be read',
        },
        empty: 'The file is empty, so there is nothing to compare',
        algorithm: 'The report was made in a way this app cannot compare',
        copyInCloud: (phone: boolean) =>
          `A possible copy ${phone ? 'on this computer' : 'on the other side'} is only in the cloud. Download it and compare again`,
        copyUnread: (phone: boolean) =>
          `A possible copy ${phone ? 'on this computer' : 'on the other side'} could not be read`,
        incomplete: 'Part of the chosen folders was not searched',
      },
      table: {
        side: 'Side',
        file: 'File',
        phoneFile: 'Phone file',
        size: 'Size in bytes',
        modified: 'Modified',
        result: 'Result',
        reason: 'Reason',
        copies: 'Copies',
      },
      errors: {
        network:
          'Choose a folder on this computer or on a USB drive. Network folders are not supported yet.',
        included: (path: string) => `This folder is already included in ${ltr(path)}.`,
        bothSides: (side: string) =>
          `This folder is already on side ${side}. A folder can't be on both sides.`,
        openReport: 'Open a phone report first.',
        addFolder: 'Add a folder first.',
        addToSide: (side: string) => `Add a folder to side ${side} first.`,
        gone: 'This file is no longer in the results.',
        nothingToExport: 'There is nothing to export yet.',
        onlyPhone: 'Only a comparison with a phone can be saved for the phone.',
        running: 'A scan is running. Stop it first.',
        tooLarge: 'The report is too large.',
        newer: 'This report was made by a newer version of FileTwin. Please update this app.',
        notReport: 'This file is not a FileTwin report. Its name should end in .filetwin.gz.',
        cannotOpen: 'This file could not be opened.',
        damaged:
          'This report is damaged or was not copied completely. Please copy it from the phone again.',
        newerData: 'This data was saved by a newer version of FileTwin. Please update the app.',
        driveNotConnected: "This file's drive is not connected.",
        scannerStopped: 'The scanner stopped unexpectedly. Please try again.',
      },
      dialogs: {
        clearing: {
          hashes: {
            message: 'Forget the files FileTwin read?',
            detail:
              'FileTwin forgets the fingerprints and photo details it read. The next search reads every file again, which can take long on a large drive. The current results are cleared.\n\nYour files are not changed.',
            button: 'Forget read files',
          },
          answers: {
            message: 'Forget your answers?',
            detail:
              'Your answers about probable versions, "Same" and "Not the same", are forgotten. Those files are suggested again.\n\nYour files are not changed.',
            button: 'Forget answers',
          },
          report: {
            message: 'Remove the phone report?',
            detail:
              "FileTwin's copy of the phone report is removed, with its results. A report you saved elsewhere stays, and you can open it again.",
            button: 'Remove report',
          },
          everything: {
            message: 'Forget everything?',
            detail:
              'Folders, results, answers, the phone report and everything FileTwin read are forgotten, as on the first start. The appearance and the language stay.\n\nYour files are not changed.',
            button: 'Forget everything',
          },
        },
        openReport: 'Open a phone report',
        reports: 'FileTwin reports',
        allFiles: 'All files',
        chooseSearch: 'Choose a folder or drive to search',
        chooseSide: (side: string) => `Choose a folder or drive for side ${side}`,
        privateMessage: 'The file will contain private details',
        privateDetail:
          'It lists the names, folders, sizes and dates of your files, on the phone and on this computer. Only share it with people you trust.',
        continue: 'Continue',
        saveResults: 'Save the results',
        table: 'Table for spreadsheets',
        results: 'FileTwin results',
        tableName: (date: string) => `FileTwin results ${date}.csv`,
      },
      settings: {
        title: 'Settings',
        appearanceNote: 'Auto follows the light or dark mode of Windows.',
        languageNote: 'Automatic follows the language of Windows.',
        saved: {
          title: 'Saved data',
          intro:
            'FileTwin remembers what it read, so a second search only reads new and changed files.',
          size: 'Size on the disk',
          folders: 'Folders',
          files: 'Files known',
          filesValue: (known: number, read: number) =>
            `${f.count(known)}, of which ${f.count(read)} read`,
          answers: 'Answers about probable versions',
          report: 'Phone report',
          reportSaved: 'Saved',
          none: 'None',
          forgetFiles: 'Forget read files',
          forgetAnswers: 'Forget answers',
          removeReport: 'Remove the phone report',
          forgetEverything: 'Forget everything',
          note: 'Each asks first. None of them changes or deletes your files.',
          done: {
            hashes: 'FileTwin forgot the files it read.',
            answers: 'Your answers were forgotten.',
            report: 'The phone report was removed.',
            everything: 'FileTwin forgot everything.',
          },
        },
        about: {
          title: 'About FileTwin',
          version: (version: string) => `Version ${version}`,
          text: 'FileTwin finds which of your files already have a copy: the files of a phone on this computer, or the files of one folder in another.',
          promises: [
            'It only reports. It never changes, moves or deletes a file.',
            'It works without the internet. Nothing it finds leaves this computer by itself.',
            'It reads each file once, and remembers it until the file changes.',
          ],
        },
        licences: {
          title: 'Licences',
          intro: 'FileTwin is built with these libraries. Their licences are below.',
          chromium: 'Show the licences of Chromium, which Electron includes',
        },
        help: {
          title: 'Help',
          intro:
            'To report a problem, copy these details and paste them in your message. They contain versions and counts, but no file or folder names.',
          copy: 'Copy technical details',
          copied: 'Technical details copied.',
        },
      },
      toastClose: 'Close the message',
    },
  };
};

export type Messages = ReturnType<typeof en>;
