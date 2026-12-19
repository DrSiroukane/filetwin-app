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
      browse: {
        views: {
          label: 'View',
          grid: 'Grid',
          list: 'List',
          details: 'Details',
          folders: 'Folders',
        },
        sort: { label: 'Sort by', size: 'Size', name: 'Name', date: 'Date', folder: 'Folder' },
        reverse: 'Reverse the order',
        filters: 'Filters',
        kind: 'Kind',
        allKinds: 'All kinds',
        year: 'Year',
        allYears: 'All years',
        noDate: 'No date',
        clear: 'Clear filters',
        shown: (count: number, bytes: number) => `${files(count)}, ${f.bytes(bytes)}`,
      },
      coverage: {
        amount: (copied: number, all: number, bytes: number, allBytes: number) =>
          `${f.count(copied)} of ${files(all)} · ${f.bytes(bytes)} of ${f.bytes(allBytes)}`,
        probable: (count: number) =>
          `Not counted: ${files(count)} with a probable other version, which is not a copy.`,
        identicalOnly: 'Only identical copies count.',
      },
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
        promise:
          'FileTwin never changes your files. It deletes only what you choose, to the Recycle Bin, after asking.',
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
        saveForPhone: 'Save for phone',
        saveTable: 'Save as table',
        saved: (path: string) => `Saved as ${ltr(path)}`,
        savedForPhone: (path: string) =>
          `Saved as ${ltr(path)}. Copy it to your phone and open it in FileTwin there.`,
        showInFolder: 'Show in folder',
        selection: {
          check: (name: string) => `Select ${name}`,
          selected: (count: number, bytes: number) =>
            `${f.count(count)} selected, ${f.bytes(bytes)}`,
          move: 'Move to Recycle Bin',
          clear: 'Clear selection',
          moved: (count: number) => `${files(count)} moved to the Recycle Bin.`,
          failed: (count: number) =>
            `${files(count)} could not be moved, and stayed where they were.`,
        },
        columns: {
          name: 'Name',
          folder: 'Folder',
          size: 'Size',
          date: 'Modified',
          note: {
            identical: 'Copy',
            probable: 'Probable version',
            'not-checked': 'Why',
            'not-found': '',
          },
        },
        sharePhone: (percent: string) => `${percent} of the phone's files are on this computer`,
        shareSide: (percent: string, side: string, other: string) =>
          `${percent} of side ${side}'s files are in side ${other}`,
        cloudOnly: 'In the cloud only, so no picture is shown',
        grid: 'Files as pictures',
        tree: 'Files by folder',
        moreInFolder: (shown: number, total: number) =>
          `Showing ${f.count(shown)} of ${files(total)} in this folder. Search to find the others.`,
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
        trash: {
          message: (count: number, bytes: number) =>
            `Move ${files(count)} (${f.bytes(bytes)}) to the Recycle Bin?`,
          seen: (drives: string, date: string) =>
            `FileTwin checked just now that an identical copy of each is still in ${drives}. They were compared on ${date}.`,
          restore: 'You can restore them from the Recycle Bin in Windows.',
          refused: (count: number) =>
            f.plural(count, {
              one: `${files(count)} stays where it is:`,
              other: `${files(count)} stay where they are:`,
            }),
          reasons: {
            'not-identical': 'no identical copy',
            'not-connected': 'its drive is not connected',
            'no-recycle-bin': 'on a drive without a Recycle Bin, where deleting is permanent',
            'cloud-only': 'only in the cloud',
            changed: 'changed since the comparison',
            'copy-gone': 'its copy is no longer there as it was',
          },
          more: (count: number) => `and ${f.count(count)} more`,
          button: 'Move to Recycle Bin',
          none: 'None of these files can go to the Recycle Bin.',
        },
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
            'It never changes or moves a file. It deletes only the identical files you choose, to the Recycle Bin, after asking.',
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
    phone: {
      tabs: {
        label: 'Sections',
        home: 'Home',
        results: 'Results',
        space: 'Space',
        settings: 'Settings',
      },
      home: {
        title: 'Photos and videos',
        photos: (count: number) => `Photos, ${files(count)}`,
        videos: (count: number) => `Videos, ${files(count)}`,
        free: 'Free on the phone',
        freeValue: (free: number, total: number) => `${f.bytes(free)} of ${f.bytes(total)}`,
        notIncluded: "Apps, documents and system files aren't included.",
        summaryTitle: 'Already on your computer',
        share: 'of your photos and videos',
        shareLabel: (percent: string) =>
          `${percent} of your photos and videos are already on your computer`,
        noResults:
          'Scan, send the report to your computer, then open its results here to see what it already has.',
        seeResults: 'See results',
        step: (n: number) => `Step ${f.count(n)}`,
      },
      access: {
        title: 'Let FileTwin see your photos and videos',
        why: 'FileTwin lists them and calculates a fingerprint of each one, so your computer can tell which it already has.',
        locations:
          'It also asks for the locations stored in them. Android otherwise hides that part of each file, which makes the fingerprint wrong. Locations are never put in a report.',
        never:
          'It never changes your files. It deletes only the files you choose, to the trash, after asking. Nothing leaves your phone by itself.',
        choose: 'Choose access',
        locationTitle: 'Photo locations are off',
        locationWhy:
          'Without it, Android removes the location from your photos and videos when an app reads them. The fingerprint is then wrong, and files you already copied would look missing.',
        locationNever: "FileTwin doesn't use your location, and never puts it in a report.",
        allowLocation: 'Allow photo locations',
        blocked: 'Android no longer asks this question. Open Permissions in the settings.',
        openSettings: 'Open settings',
      },
      scan: {
        listing: 'Listing your photos and videos…',
        progress: (done: number, total: number, bytesDone: number, bytesTotal: number) =>
          `${f.count(done)} of ${files(total)}, ${f.bytes(bytesDone)} of ${f.bytes(bytesTotal)}`,
        cooling: 'The phone is too hot. The scan continues when it has cooled down.',
        leave:
          'You can leave the app or turn off the screen. If the scan stops, you can continue it later without starting again.',
        scanning: 'Scanning',
        stop: 'Stop',
        title: 'Scan',
        last: 'Last scan',
        ready: 'Ready to compare',
        pending: 'Still to read',
        partial: 'This scan covers only the photos and videos you selected for FileTwin.',
        first: 'The first scan reads every photo and video once. Later scans only read new ones.',
        failed: (reason: string) => `The scan failed: ${reason}`,
        start: 'Start scan',
        again: 'Scan again',
        continue: 'Continue scan',
        readAgain: 'Read every file again',
        unread: {
          'original-unavailable': 'Android hid part of the file, because location access is off',
          'changed-during-read': 'Changed while being read',
          'permission-denied': 'Android refused access',
          'read-error': 'Could not be opened',
          empty: 'Empty file',
          other: 'Could not be read',
        },
        stopped: {
          'low-battery':
            "The last scan didn't finish, because the battery was low. Charge the phone and continue.",
          'time-limit':
            "The last scan didn't finish, because Android limits work in the background. Continue it now.",
          other: "The last scan didn't finish.",
        },
      },
      report: {
        title: 'Report',
        send: 'Send the report to your computer to see which files it already has.',
        contains:
          'It contains names, folders, sizes, dates and fingerprints, but no pictures and no locations. Someone who has the same file could tell from its fingerprint that you have it too, so only share the report with people you trust.',
        incomplete: "The scan didn't finish, so the report will be marked as incomplete.",
        failed: (reason: string) => `The report couldn't be created: ${reason}`,
        save: 'Save to Downloads',
        share: 'Share',
        shareTitle: 'Share report',
        saved: (path: string) => `Saved as ${ltr(path)}`,
      },
      resultsCard: {
        title: 'Results from your computer',
        compared: 'Compared',
        inResults: 'In the results',
        show: 'Show results',
        how: 'In FileTwin on the computer, choose "Save for phone". Copy that file to this phone, then open it here.',
        opening: 'Opening results…',
        openNewer: 'Open newer results',
        open: 'Open results',
      },
      results: {
        title: 'Results',
        groups: {
          identical: 'Identical',
          probable: 'Probably',
          'not-found': 'Not found',
          'not-checked': 'Not checked',
          changed: 'Changed',
        },
        explanations: {
          identical:
            'The same content was on your computer when it was searched. Check that a copy is still there before you remove anything.',
          probable:
            'Not identical, but probably another version on the computer, such as a smaller copy. Open it on the computer and compare before you remove anything.',
          'not-found': 'No file with the same content was in the folders that were searched.',
          'not-checked':
            "FileTwin couldn't tell if these files are on the computer. Tap one to see why.",
          changed:
            'Changed after the scan, so the results no longer apply. Scan and compare again.',
        },
        compared: (when: string, scanned: string) =>
          `Compared ${when}, with a phone scan from ${scanned}`,
        incomplete: 'Some folders on the computer were not searched completely.',
        otherPhone: (device: string) =>
          `None of these files are on this phone. The results are for: ${device}.`,
        missing: (count: number) =>
          f.plural(count, {
            one: `${files(count)} from the results is no longer on this phone, or not shared with FileTwin.`,
            other: `${files(count)} from the results are no longer on this phone, or not shared with FileTwin.`,
          }),
        search: 'Search names and folders',
        kinds: { photos: 'Photos', videos: 'Videos' },
        item: (name: string, size: number, date: string) => `${name}, ${f.bytes(size)}, ${date}`,
        allFolders: 'All folders',
        folder: (name: string, count: number, bytes: number) =>
          `${name}: ${files(count)}, ${f.bytes(bytes)}`,
        noAccess: 'FileTwin has no access to your photos and videos.',
        noFiles: 'No files',
        tab: (label: string, count: number) => `${label}: ${files(count)}`,
        suggestion: (clues: string, size: number, date: string) =>
          `${clues}. ${f.bytes(size)} on the computer, seen ${date}`,
        saidSame: 'On the computer, you said it is the same.',
        seen: (drive: string, date: string) => `${drive}, seen ${date}`,
        openGallery: 'Open in gallery',
        drag: 'Drag down to close',
        reasons: {
          'empty-file': 'The file is empty',
          'phone-file-unread': 'FileTwin could not read this file during the scan',
          'different-algorithm': 'The two apps could not compare this file. Update both',
          'computer-files-unread': 'A possible copy on the computer could not be read',
          'scan-incomplete': 'Part of the chosen folders was not searched',
          'newer-version': 'The computer used a newer version of FileTwin. Update this app',
          other: 'This file could not be compared',
        },
        damaged:
          'This file is damaged, or is not from FileTwin. Please copy it from the computer again.',
        newer: 'This file was made by a newer version of FileTwin. Please update this app.',
        notResults:
          'This isn\'t a results file. On the computer, choose "Save for phone" in FileTwin.',
        notOpened:
          'FileTwin was not allowed to open this file. In FileTwin, tap "Open results" and choose it there.',
      },
      trash: {
        title: 'Trash',
        intro:
          "Photos and videos in Android's trash. Select them to restore them or delete them for ever. Android deletes them for ever when their time is up.",
        empty: 'The trash is empty.',
        daysLeft: (days: number) =>
          days < 1
            ? 'Deleted for ever today'
            : f.plural(days, {
                one: `${f.count(days)} day left`,
                other: `${f.count(days)} days left`,
              }),
        move: 'Move to trash',
        moveTitle: 'Move to the trash?',
        moveMessage: (name: string, size: number) =>
          `${name} (${f.bytes(size)}) goes to Android's trash. You can restore it there for 30 days.`,
        seen: (drive: string, date: string) => `An identical copy was on ${drive} on ${date}.`,
        old: (days: number) =>
          `These results are ${f.count(days)} days old. Check on the computer that the copy is still there.`,
        moveButton: 'Move',
        moved: 'Moved to the trash.',
        changed: 'This file changed since the scan, so it was not moved to the trash.',
        restoreTitle: 'Restore this file?',
        restoreMessage: (name: string) => `${name} goes back to its folder and to the gallery.`,
        restore: 'Restore',
        restored: 'Restored.',
        selected: (count: number, bytes: number) => `${f.count(count)} selected, ${f.bytes(bytes)}`,
        selectAll: 'Select all',
        endSelection: 'Stop selecting',
        moveManyMessage: (count: number, bytes: number) =>
          `${files(count)} (${f.bytes(bytes)}) go to Android's trash. You can restore them there for 30 days.`,
        seenMany: (drives: string, date: string) =>
          `Their identical copies were on ${drives}. The oldest was seen on ${date}.`,
        movedMany: (count: number) => `${files(count)} moved to the trash.`,
        leftOut: (count: number, names: string) =>
          f.plural(count, {
            one: `${files(count)} changed since the scan and stayed: ${names}`,
            other: `${files(count)} changed since the scan and stayed: ${names}`,
          }),
        restoreManyTitle: (count: number) => `Restore ${files(count)}?`,
        restoreManyMessage: 'They go back to their folders and to the gallery.',
        restoredMany: (count: number) => `${files(count)} restored.`,
        deleteTitle: 'Delete for ever?',
        deleteMessage: (count: number, bytes: number) =>
          `${files(count)} (${f.bytes(bytes)}) will be deleted for ever. This cannot be undone.`,
        deleteButton: 'Delete for ever',
        deleted: (count: number) => `${files(count)} deleted for ever.`,
      },
      overview: {
        title: 'What takes space',
        intro: 'Photos and videos only. Tap a file to open it in your gallery.',
        tabs: { largest: 'Largest', folders: 'Folders', years: 'Years' },
        mainFolder: 'Main folder',
        smaller: (count: number) =>
          f.plural(count, {
            one: `And ${f.count(count)} smaller folder`,
            other: `And ${f.count(count)} smaller folders`,
          }),
        none: 'No photos or videos',
        bar: (label: string, count: number, bytes: number) =>
          `${label}: ${files(count)}, ${f.bytes(bytes)}`,
        video: 'Video',
        results: {
          identical: 'Identical copy on the computer',
          probable: 'Probably another version on the computer',
          'not-found': 'Not found on the computer',
          'not-checked': 'Not checked on the computer',
        },
      },
      settings: {
        title: 'Settings',
        appearanceNote: 'Auto follows the dark theme of Android.',
        languageNote: 'Automatic follows the language of Android.',
        restartTitle: 'Restart FileTwin?',
        restartMessage:
          'Arabic reads from right to left, so FileTwin restarts to change the direction of the screen.',
        restart: 'Restart',
        whileScanning: 'The language can be changed when the scan has finished.',
        permissions: {
          title: 'Permissions',
          photos: 'Photos and videos',
          locations: 'Locations in photos',
          notifications: 'Notifications',
          access: { full: 'All', partial: 'Only some', none: 'Not allowed' },
          allowed: 'Allowed',
          notAllowed: 'Not allowed',
          on: 'On',
          off: 'Off',
          why: 'FileTwin needs the original photos and videos, with their locations, to read them exactly. Locations never go into a report. Notifications show a scan that continues in the background.',
          openSettings: 'Open Android settings',
          turnOn: 'Turn on notifications',
        },
        saved: {
          title: 'Saved data',
          intro:
            'FileTwin remembers what it read, so the next scan only reads new and changed files.',
          files: 'Files known',
          filesValue: (known: number, read: number) => `${f.count(known)}, ${f.count(read)} read`,
          size: 'Size of what was read',
          results: 'Results from the computer',
          temporary: 'Temporary files',
          none: 'None',
          forgetFiles: 'Forget read files',
          forgetFilesTitle: 'Forget the files FileTwin read?',
          forgetFilesMessage:
            'The next scan reads every photo and video again, which can take a while. Your photos and videos are not changed.',
          forget: 'Forget',
          forgetFilesDone: 'FileTwin forgot the files it read.',
          removeResults: "Remove the computer's results",
          removeResultsTitle: "Remove the computer's results?",
          removeResultsMessage: 'You can open them again from the file the computer saved.',
          remove: 'Remove',
          removeResultsDone: "The computer's results were removed.",
          clearTemporary: 'Clear temporary files',
          clearTemporaryTitle: 'Clear temporary files?',
          clearTemporaryMessage:
            'Copies of reports made for saving or sharing are removed. Reports already saved in Downloads stay.',
          clear: 'Clear',
          clearTemporaryDone: 'Temporary files were cleared.',
          note: 'Each asks first. None of them changes your photos and videos.',
        },
        about: {
          title: 'About FileTwin',
          version: 'Version',
          text: 'FileTwin finds which of your photos and videos are already on your computer. It never changes or moves a file, and deletes only the identical files you choose, to the trash, after asking.',
          offline:
            'It has no internet access. A report or a file of results leaves the phone only when you save or share it.',
        },
        licences: {
          title: 'Licences',
          intro: (count: number) =>
            `FileTwin is built with ${f.count(count)} libraries and components. Their licences can be read here.`,
          show: 'Show licences',
        },
        help: {
          title: 'Help',
          intro:
            'To report a problem, share these details with your message. They contain versions and counts, but no file or folder names.',
          share: 'Share technical details',
        },
      },
      errors: {
        noAccess: 'FileTwin has no access to your photos and videos.',
        nothingScanned: 'Nothing has been scanned yet.',
        running: 'A scan is running.',
        cannotOpen: 'Android could not open the file.',
        cannotCreate: 'Android could not create the file.',
        tooLarge: 'The file is too large.',
        cannotSaveResults: 'The results could not be saved.',
        noList: 'Android did not give the list of photos and videos.',
        noFile: 'Android gave no file.',
      },
    },
  };
};

export type Messages = ReturnType<typeof en>;
