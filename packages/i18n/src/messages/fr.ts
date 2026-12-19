import { ltr } from '../direction';
import type { Format } from '../format';
import type { Messages } from './en';

export const fr = (f: Format): Messages => {
  const files = (n: number) =>
    f.plural(n, { one: `${f.count(n)} fichier`, other: `${f.count(n)} fichiers` });
  const ago = (n: number, one: string, many: string) =>
    f.plural(n, { one: `il y a ${f.count(n)} ${one}`, other: `il y a ${f.count(n)} ${many}` });
  return {
    common: {
      results: {
        identical: 'Identique',
        probable: 'Probablement le même',
        'not-found': 'Introuvable',
        'not-checked': 'Non vérifié',
      },
      clues: {
        'capture-time': 'Même heure de prise de vue',
        'recording-time': "Même heure d'enregistrement",
        proportions: 'Mêmes proportions',
        duration: 'Même durée',
        name: 'Même nom',
        'modified-time': 'Même date de modification',
      },
      files,
      age(days: number) {
        if (days < 1) return "aujourd'hui";
        if (days < 60) return ago(days, 'jour', 'jours');
        if (days < 730) return ago(Math.floor(days / 30), 'mois', 'mois');
        return ago(Math.floor(days / 365), 'an', 'ans');
      },
      back: 'Retour',
      close: 'Fermer',
      cancel: 'Annuler',
      appearance: { title: 'Apparence', auto: 'Auto', light: 'Clair', dark: 'Sombre' },
      language: { title: 'Langue', auto: 'Automatique' },
      listSeparator: ', ',
      sides: { a: 'A', b: 'B' },
      browse: {
        views: {
          label: 'Affichage',
          grid: 'Grille',
          list: 'Liste',
          details: 'Détails',
          folders: 'Dossiers',
        },
        sort: { label: 'Trier par', size: 'Taille', name: 'Nom', date: 'Date', folder: 'Dossier' },
        reverse: "Inverser l'ordre",
        filters: 'Filtres',
        kind: 'Type',
        allKinds: 'Tous les types',
        year: 'Année',
        allYears: 'Toutes les années',
        noDate: 'Sans date',
        clear: 'Effacer les filtres',
        shown: (count: number, bytes: number) => `${files(count)}, ${f.bytes(bytes)}`,
      },
      coverage: {
        amount: (copied: number, all: number, bytes: number, allBytes: number) =>
          `${f.count(copied)} sur ${files(all)} · ${f.bytes(bytes)} sur ${f.bytes(allBytes)}`,
        probable: (count: number) =>
          `Non comptés : ${files(count)} avec une autre version probable, qui n'est pas une copie.`,
        identicalOnly: 'Seules les copies identiques comptent.',
      },
    },
    desktop: {
      modes: {
        label: 'Que comparer',
        phone: 'Téléphone et ordinateur',
        folders: 'Deux dossiers',
      },
      kinds: {
        images: 'Images',
        videos: 'Vidéos',
        audio: 'Audio',
        documents: 'Documents',
        archives: 'Archives',
        other: 'Autres fichiers',
      },
      drives: { local: 'Disque local', removable: 'Lecteur amovible' },
      setup: {
        reportTitle: '1. Rapport du téléphone',
        reportEmpty:
          'Enregistrez un rapport dans FileTwin sur votre téléphone, copiez-le ici et ouvrez-le. Vous pouvez aussi le déposer sur cette fenêtre.',
        openReport: 'Ouvrir le rapport',
        openAnother: 'Ouvrir un autre rapport',
        reportSize: (count: number, bytes: number) => `${files(count)}, ${f.bytes(bytes)}`,
        scanned: (date: string, age: string) => `Analysé le ${date} (${age})`,
        old: 'Ce rapport est ancien. Les fichiers du téléphone ont pu changer depuis.',
        incomplete: "L'analyse du téléphone ne s'est pas terminée.",
        partial: 'Ce rapport ne couvre que les photos et vidéos partagées avec FileTwin.',
        searchTitle: '2. Où chercher',
        searchEmpty: 'Choisissez les dossiers ou disques où vous gardez des copies.',
        sideTitle: (number: number, side: string) => `${number}. Côté ${side}`,
        sideAEmpty: "Choisissez un dossier ou un disque, par exemple celui d'où vous copiez.",
        sideBEmpty:
          'Choisissez où peuvent se trouver des copies, par exemple une clé USB ou une sauvegarde.',
        kindsTitle: '3. Types de fichiers à vérifier',
        kindsNote:
          'Les copies sont trouvées quel que soit leur type, même avec une autre extension.',
        addFolder: 'Ajouter un dossier ou un disque',
        remove: 'Retirer',
        removeFolder: (path: string) => `Retirer ${ltr(path)}`,
        searched: (age: string, complete: boolean) =>
          `Parcouru ${age}${complete ? '' : ', pas entièrement'}`,
        notSearched: 'Pas encore parcouru',
        leftOut: (path: string, side: string) =>
          `${ltr(path)} est du côté ${side} : il est donc exclu ici.`,
        notConnectedUsing: (date: string) => `Non connecté. La recherche du ${date} est utilisée.`,
        notConnected: 'Non connecté. Connectez-le pour le parcourir.',
        compare: 'Comparer',
        compareAgain: 'Comparer à nouveau',
        readAgain: 'Comparer en relisant tous les fichiers',
        readAgainHint: 'Normalement, les fichiers qui semblent inchangés ne sont pas relus.',
        promise:
          'FileTwin ne modifie jamais vos fichiers. Il ne supprime que ce que vous choisissez, dans la Corbeille, après vous avoir demandé.',
        settings: 'Paramètres',
      },
      results: {
        explanations: {
          'not-found': 'Aucun fichier au contenu identique dans les dossiers parcourus.',
          probable:
            "Pas identique, mais probablement une autre version, comme une copie réduite faite par une application de messagerie. Comparez-les et dites s'il s'agit du même fichier.",
          identical:
            'Au moins un fichier au contenu exactement identique se trouve dans les dossiers parcourus.',
          'not-checked':
            "FileTwin ne peut pas dire si ces fichiers sont sur l'ordinateur. Sélectionnez-en un pour savoir pourquoi.",
        },
        notCheckedOtherSide:
          "FileTwin ne peut pas dire si ces fichiers sont de l'autre côté. Sélectionnez-en un pour savoir pourquoi.",
        listing: 'Recherche des fichiers…',
        details: "Recherche d'autres versions…",
        reading: 'Lecture des copies possibles…',
        readingDates: 'Lecture des dates',
        readingFiles: 'Lecture des fichiers',
        found: (count: number) =>
          f.plural(count, {
            one: `${files(count)} trouvé`,
            other: `${files(count)} trouvés`,
          }),
        progress: (done: number, total: number) => `${f.count(done)} sur ${files(total)}`,
        progressBytes: (done: number, total: number) => `${f.bytes(done)} sur ${f.bytes(total)}`,
        detailsNote: 'Seules les dates et les tailles sont lues, une fois par photo ou vidéo.',
        phoneNote: "Seuls les fichiers de même taille qu'un fichier du téléphone sont lus.",
        foldersNote: 'Seuls les fichiers dont la taille existe des deux côtés sont lus.',
        stop: 'Arrêter',
        problems: (count: number) =>
          f.plural(count, {
            one: "1 fichier ou dossier n'a pas pu être ouvert",
            other: `${f.count(count)} fichiers ou dossiers n'ont pas pu être ouverts`,
          }),
        andOthers: 'Et d’autres.',
        allFoundPhone:
          'Chaque fichier du téléphone a une copie identique dans les dossiers parcourus.',
        allFoundSide: (from: string, to: string) =>
          `Chaque fichier vérifié du côté ${from} a une copie identique du côté ${to}.`,
        whose: 'Fichiers de quel côté',
        filesFrom: (side: string) => `Fichiers du côté ${side}`,
        notOn: (count: number, side: string) =>
          f.plural(count, {
            one: `${f.count(count)} absent du côté ${side}`,
            other: `${f.count(count)} absents du côté ${side}`,
          }),
        incomplete:
          "Certains dossiers n'ont pas été entièrement parcourus : les fichiers sans copie sont classés « Non vérifié ».",
        tabs: 'Résultats',
        searched: (folders: string[]) => `Parcouru : ${folders.map(ltr).join(', ')}`,
        search: 'Chercher des noms et des dossiers',
        saveForPhone: 'Enregistrer pour le téléphone',
        saveTable: 'Enregistrer en tableau',
        saved: (path: string) => `Enregistré sous ${ltr(path)}`,
        savedForPhone: (path: string) =>
          `Enregistré sous ${ltr(path)}. Copiez-le sur votre téléphone et ouvrez-le dans FileTwin.`,
        showInFolder: 'Afficher dans le dossier',
        selection: {
          check: (name: string) => `Sélectionner ${name}`,
          selected: (count: number, bytes: number) =>
            f.plural(count, {
              one: `${f.count(count)} sélectionné, ${f.bytes(bytes)}`,
              other: `${f.count(count)} sélectionnés, ${f.bytes(bytes)}`,
            }),
          move: 'Mettre dans la Corbeille',
          clear: 'Effacer la sélection',
          moved: (count: number) => `${files(count)} mis dans la Corbeille.`,
          failed: (count: number) =>
            f.plural(count, {
              one: `${files(count)} n'a pas pu être déplacé, et est resté à sa place.`,
              other: `${files(count)} n'ont pas pu être déplacés, et sont restés à leur place.`,
            }),
        },
        columns: {
          name: 'Nom',
          folder: 'Dossier',
          size: 'Taille',
          date: 'Modifié',
          note: {
            identical: 'Copie',
            probable: 'Version probable',
            'not-checked': 'Pourquoi',
            'not-found': '',
          },
        },
        sharePhone: (percent: string) =>
          `${percent} des fichiers du téléphone sont sur cet ordinateur`,
        shareSide: (percent: string, side: string, other: string) =>
          `${percent} des fichiers du côté ${side} sont dans le côté ${other}`,
        cloudOnly: 'Seulement dans le cloud, donc sans aperçu',
        grid: 'Fichiers en images',
        tree: 'Fichiers par dossier',
        moreInFolder: (shown: number, total: number) =>
          `${f.count(shown)} affichés sur ${files(total)} dans ce dossier. Cherchez pour trouver les autres.`,
        width: 'Largeur des détails',
        menu: {
          details: 'Afficher les détails',
          show: "Afficher dans l'Explorateur",
          showCopy: "Afficher la copie dans l'Explorateur",
          copyPath: 'Copier le chemin',
        },
        pathCopied: 'Chemin copié.',
        noMatch: 'Aucun fichier ne correspond à votre recherche.',
        noFiles: 'Aucun fichier.',
        more: (count: number) => ` et ${f.count(count)} autre${count > 1 ? 's' : ''}`,
        phoneTitle: 'Quels fichiers du téléphone sont déjà sur cet ordinateur ?',
        noReport: 'Commencez par ouvrir un rapport de votre téléphone.',
        noSearch: 'Choisissez maintenant où chercher des copies.',
        readyPhone: 'Prêt. Appuyez sur Comparer.',
        foldersTitle: "Quels fichiers d'un endroit sont déjà dans l'autre ?",
        noSideA: 'Commencez par choisir un dossier ou un disque pour le côté A.',
        noSideB: 'Choisissez maintenant un dossier ou un disque pour le côté B.',
        readyFolders: 'Prêt. Choisissez les types de fichiers, puis appuyez sur Comparer.',
      },
      details: {
        region: 'Détails du fichier',
        onPhone: 'Sur le téléphone',
        onSide: (side: string) => `Du côté ${side}`,
        size: 'Taille',
        taken: 'Pris le',
        recorded: 'Enregistré le',
        modified: 'Modifié le',
        pixels: 'Taille en pixels',
        length: 'Durée',
        seconds: (seconds: number) =>
          `${new Intl.NumberFormat(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(seconds)} s`,
        phone: 'Téléphone',
        thisFile: 'Ce fichier',
        side: (side: string) => `Côté ${side}`,
        showThis: "Afficher ce fichier dans l'Explorateur",
        show: "Afficher dans l'Explorateur",
        notConnected: "Le disque n'est pas connecté.",
        notIdentical:
          'Ce ne sont pas des copies identiques. Ouvrez-les et comparez-les avant de vous y fier.',
        identicalCopies: 'Copies identiques',
        otherVersions: 'Probablement d’autres versions',
        possibleCopies: 'Copies possibles',
        seen: (drive: string, date: string) => `${drive}, vu le ${date}`,
        saidSame: "Vous avez dit qu'il s'agit de la même photo ou vidéo.",
        undo: 'Annuler',
        same: "C'est le même",
        notSame: 'Pas le même',
      },
      notes: {
        saidSame: (path: string) => `Vous avez dit que c'est le même : ${ltr(path)}`,
        probably: (path: string) => `Probablement : ${ltr(path)}`,
      },
      reasons: {
        phone: {
          'original-unavailable':
            'Le téléphone a masqué une partie de ce fichier. Autorisez la localisation des photos et analysez à nouveau',
          'not-reached': "L'analyse du téléphone s'est arrêtée avant ce fichier",
          'changed-during-read': "Le fichier a changé pendant l'analyse du téléphone",
          other: "Le téléphone n'a pas pu lire ce fichier",
        },
        computer: {
          'cloud-only':
            'Ce fichier est seulement dans le cloud. Téléchargez-le et comparez à nouveau',
          'not-reached': "La recherche s'est arrêtée avant ce fichier. Comparez à nouveau",
          'changed-during-read': 'Le fichier a changé pendant sa lecture. Comparez à nouveau',
          other: "Ce fichier n'a pas pu être lu",
        },
        empty: "Le fichier est vide : il n'y a rien à comparer",
        algorithm: "Le rapport a été créé d'une façon que cette application ne peut pas comparer",
        copyInCloud: (phone: boolean) =>
          `Une copie possible ${phone ? 'sur cet ordinateur' : "de l'autre côté"} est seulement dans le cloud. Téléchargez-la et comparez à nouveau`,
        copyUnread: (phone: boolean) =>
          `Une copie possible ${phone ? 'sur cet ordinateur' : "de l'autre côté"} n'a pas pu être lue`,
        incomplete: "Une partie des dossiers choisis n'a pas été parcourue",
      },
      table: {
        side: 'Côté',
        file: 'Fichier',
        phoneFile: 'Fichier du téléphone',
        size: 'Taille en octets',
        modified: 'Modifié le',
        result: 'Résultat',
        reason: 'Raison',
        copies: 'Copies',
      },
      errors: {
        network:
          'Choisissez un dossier sur cet ordinateur ou sur une clé USB. Les dossiers réseau ne sont pas encore pris en charge.',
        included: (path: string) => `Ce dossier est déjà inclus dans ${ltr(path)}.`,
        bothSides: (side: string) =>
          `Ce dossier est déjà du côté ${side}. Un dossier ne peut pas être des deux côtés.`,
        openReport: "Ouvrez d'abord un rapport du téléphone.",
        addFolder: "Ajoutez d'abord un dossier.",
        addToSide: (side: string) => `Ajoutez d'abord un dossier au côté ${side}.`,
        gone: "Ce fichier n'est plus dans les résultats.",
        nothingToExport: "Il n'y a encore rien à enregistrer.",
        onlyPhone:
          'Seule une comparaison avec un téléphone peut être enregistrée pour le téléphone.',
        running: "Une recherche est en cours. Arrêtez-la d'abord.",
        tooLarge: 'Le rapport est trop volumineux.',
        newer:
          'Ce rapport a été créé par une version plus récente de FileTwin. Veuillez mettre à jour cette application.',
        notReport:
          "Ce fichier n'est pas un rapport FileTwin. Son nom devrait se terminer par .filetwin.gz.",
        cannotOpen: "Ce fichier n'a pas pu être ouvert.",
        damaged:
          "Ce rapport est endommagé ou n'a pas été copié entièrement. Copiez-le à nouveau depuis le téléphone.",
        newerData:
          'Ces données ont été enregistrées par une version plus récente de FileTwin. Veuillez mettre à jour l’application.',
        driveNotConnected: "Le disque de ce fichier n'est pas connecté.",
        scannerStopped: "La recherche s'est arrêtée de façon inattendue. Veuillez réessayer.",
      },
      dialogs: {
        trash: {
          message: (count: number, bytes: number) =>
            `Mettre ${files(count)} (${f.bytes(bytes)}) dans la Corbeille ?`,
          seen: (drives: string, date: string) =>
            `FileTwin vient de vérifier qu'une copie identique de chacun est toujours dans ${drives}. Ils ont été comparés le ${date}.`,
          restore: 'Vous pouvez les restaurer depuis la Corbeille de Windows.',
          refused: (count: number) =>
            f.plural(count, {
              one: `${files(count)} reste à sa place :`,
              other: `${files(count)} restent à leur place :`,
            }),
          reasons: {
            'not-identical': 'aucune copie identique',
            'not-connected': "son disque n'est pas connecté",
            'no-recycle-bin': 'sur un disque sans Corbeille, où la suppression est définitive',
            'cloud-only': 'seulement dans le cloud',
            changed: 'modifié depuis la comparaison',
            'copy-gone': "sa copie n'y est plus telle qu'elle était",
          },
          more: (count: number) => `et ${f.count(count)} autres`,
          button: 'Mettre dans la Corbeille',
          none: 'Aucun de ces fichiers ne peut aller dans la Corbeille.',
        },
        clearing: {
          hashes: {
            message: 'Oublier les fichiers lus par FileTwin ?',
            detail:
              "FileTwin oublie les empreintes et les détails des photos qu'il a lus. La prochaine recherche relira tous les fichiers, ce qui peut être long sur un grand disque. Les résultats actuels sont effacés.\n\nVos fichiers ne sont pas modifiés.",
            button: 'Oublier les fichiers lus',
          },
          answers: {
            message: 'Oublier vos réponses ?',
            detail:
              'Vos réponses sur les versions probables, « C’est le même » et « Pas le même », sont oubliées. Ces fichiers seront de nouveau proposés.\n\nVos fichiers ne sont pas modifiés.',
            button: 'Oublier les réponses',
          },
          report: {
            message: 'Retirer le rapport du téléphone ?',
            detail:
              'La copie du rapport gardée par FileTwin est retirée, avec ses résultats. Un rapport enregistré ailleurs reste, et vous pourrez le rouvrir.',
            button: 'Retirer le rapport',
          },
          everything: {
            message: 'Tout oublier ?',
            detail:
              "Les dossiers, les résultats, les réponses, le rapport du téléphone et tout ce que FileTwin a lu sont oubliés, comme au premier démarrage. L'apparence et la langue restent.\n\nVos fichiers ne sont pas modifiés.",
            button: 'Tout oublier',
          },
        },
        openReport: 'Ouvrir un rapport du téléphone',
        reports: 'Rapports FileTwin',
        allFiles: 'Tous les fichiers',
        chooseSearch: 'Choisissez un dossier ou un disque à parcourir',
        chooseSide: (side: string) => `Choisissez un dossier ou un disque pour le côté ${side}`,
        privateMessage: 'Le fichier contiendra des informations privées',
        privateDetail:
          "Il liste les noms, dossiers, tailles et dates de vos fichiers, sur le téléphone et sur cet ordinateur. Ne le partagez qu'avec des personnes de confiance.",
        continue: 'Continuer',
        saveResults: 'Enregistrer les résultats',
        table: 'Tableau pour tableur',
        results: 'Résultats FileTwin',
        tableName: (date: string) => `Résultats FileTwin ${date}.csv`,
      },
      settings: {
        title: 'Paramètres',
        appearanceNote: 'Auto suit le mode clair ou sombre de Windows.',
        languageNote: 'Automatique suit la langue de Windows.',
        saved: {
          title: 'Données enregistrées',
          intro:
            "FileTwin se souvient de ce qu'il a lu : une nouvelle recherche ne lit que les fichiers nouveaux ou modifiés.",
          size: 'Taille sur le disque',
          folders: 'Dossiers',
          files: 'Fichiers connus',
          filesValue: (known: number, read: number) =>
            `${f.count(known)}, dont ${f.count(read)} lus`,
          answers: 'Réponses sur les versions probables',
          report: 'Rapport du téléphone',
          reportSaved: 'Enregistré',
          none: 'Aucun',
          forgetFiles: 'Oublier les fichiers lus',
          forgetAnswers: 'Oublier les réponses',
          removeReport: 'Retirer le rapport du téléphone',
          forgetEverything: 'Tout oublier',
          note: "Chaque action demande d'abord. Aucune ne modifie ni ne supprime vos fichiers.",
          done: {
            hashes: 'FileTwin a oublié les fichiers lus.',
            answers: 'Vos réponses ont été oubliées.',
            report: 'Le rapport du téléphone a été retiré.',
            everything: 'FileTwin a tout oublié.',
          },
        },
        about: {
          title: 'À propos de FileTwin',
          version: (version: string) => `Version ${version}`,
          text: "FileTwin trouve lesquels de vos fichiers ont déjà une copie : les fichiers d'un téléphone sur cet ordinateur, ou les fichiers d'un dossier dans un autre.",
          promises: [
            'Il ne modifie et ne déplace jamais aucun fichier. Il ne supprime que les fichiers identiques que vous choisissez, dans la Corbeille, après vous avoir demandé.',
            "Il fonctionne sans internet. Rien de ce qu'il trouve ne quitte cet ordinateur de lui-même.",
            "Il lit chaque fichier une fois, et s'en souvient jusqu'à ce que le fichier change.",
          ],
        },
        licences: {
          title: 'Licences',
          intro: 'FileTwin est construit avec ces bibliothèques. Leurs licences sont ci-dessous.',
          chromium: 'Afficher les licences de Chromium, inclus dans Electron',
        },
        help: {
          title: 'Aide',
          intro:
            'Pour signaler un problème, copiez ces détails et collez-les dans votre message. Ils contiennent des versions et des nombres, mais aucun nom de fichier ou de dossier.',
          copy: 'Copier les détails techniques',
          copied: 'Détails techniques copiés.',
        },
      },
      toastClose: 'Fermer le message',
    },
    phone: {
      tabs: {
        label: 'Sections',
        home: 'Accueil',
        results: 'Résultats',
        space: 'Espace',
        settings: 'Paramètres',
      },
      home: {
        title: 'Photos et vidéos',
        photos: (count: number) => `Photos, ${files(count)}`,
        videos: (count: number) => `Vidéos, ${files(count)}`,
        free: 'Libre sur le téléphone',
        freeValue: (free: number, total: number) => `${f.bytes(free)} sur ${f.bytes(total)}`,
        notIncluded: 'Les applications, documents et fichiers système ne sont pas comptés.',
        summaryTitle: 'Déjà sur votre ordinateur',
        share: 'de vos photos et vidéos',
        shareLabel: (percent: string) =>
          `${percent} de vos photos et vidéos sont déjà sur votre ordinateur`,
        noResults:
          "Analysez, envoyez le rapport à votre ordinateur, puis ouvrez ses résultats ici pour voir ce qu'il a déjà.",
        seeResults: 'Voir les résultats',
        step: (n: number) => `Étape ${f.count(n)}`,
      },
      access: {
        title: 'Laissez FileTwin voir vos photos et vidéos',
        why: 'FileTwin les liste et calcule l’empreinte de chacune, pour que votre ordinateur sache lesquelles il a déjà.',
        locations:
          'Il demande aussi les lieux enregistrés dans ces fichiers. Sinon, Android masque cette partie de chaque fichier, ce qui fausse l’empreinte. Les lieux ne sont jamais mis dans un rapport.',
        never:
          'Il ne modifie jamais vos fichiers. Il ne supprime que ceux que vous choisissez, dans la corbeille, après vous avoir demandé. Rien ne quitte votre téléphone de lui-même.',
        choose: 'Choisir l’accès',
        locationTitle: 'La localisation des photos est désactivée',
        locationWhy:
          'Sans elle, Android retire le lieu de vos photos et vidéos quand une application les lit. L’empreinte est alors fausse, et des fichiers déjà copiés sembleraient manquer.',
        locationNever: 'FileTwin n’utilise pas votre position et ne la met jamais dans un rapport.',
        allowLocation: 'Autoriser la localisation des photos',
        blocked: 'Android ne pose plus cette question. Ouvrez Autorisations dans les paramètres.',
        openSettings: 'Ouvrir les paramètres',
      },
      scan: {
        listing: 'Liste de vos photos et vidéos…',
        progress: (done: number, total: number, bytesDone: number, bytesTotal: number) =>
          `${f.count(done)} sur ${files(total)}, ${f.bytes(bytesDone)} sur ${f.bytes(bytesTotal)}`,
        cooling: 'Le téléphone est trop chaud. L’analyse reprend quand il a refroidi.',
        leave:
          'Vous pouvez quitter l’application ou éteindre l’écran. Si l’analyse s’arrête, vous pourrez la poursuivre plus tard sans recommencer.',
        scanning: 'Analyse en cours',
        stop: 'Arrêter',
        title: 'Analyse',
        last: 'Dernière analyse',
        ready: 'Prêts à comparer',
        pending: 'Encore à lire',
        partial:
          'Cette analyse ne couvre que les photos et vidéos que vous avez choisies pour FileTwin.',
        first:
          'La première analyse lit chaque photo et vidéo une fois. Les suivantes ne lisent que les nouvelles.',
        failed: (reason: string) => `L’analyse a échoué : ${reason}`,
        start: 'Lancer l’analyse',
        again: 'Analyser à nouveau',
        continue: 'Poursuivre l’analyse',
        readAgain: 'Relire tous les fichiers',
        unread: {
          'original-unavailable':
            'Android a masqué une partie du fichier, car l’accès à la localisation est désactivé',
          'changed-during-read': 'Modifié pendant la lecture',
          'permission-denied': 'Android a refusé l’accès',
          'read-error': 'Impossible à ouvrir',
          empty: 'Fichier vide',
          other: 'Impossible à lire',
        },
        stopped: {
          'low-battery':
            'La dernière analyse ne s’est pas terminée, car la batterie était faible. Chargez le téléphone et poursuivez.',
          'time-limit':
            'La dernière analyse ne s’est pas terminée, car Android limite le travail en arrière-plan. Poursuivez-la maintenant.',
          other: 'La dernière analyse ne s’est pas terminée.',
        },
      },
      report: {
        title: 'Rapport',
        send: 'Envoyez le rapport à votre ordinateur pour savoir quels fichiers il a déjà.',
        contains:
          'Il contient les noms, dossiers, tailles, dates et empreintes, mais aucune image ni aucun lieu. Quelqu’un qui a le même fichier pourrait savoir grâce à son empreinte que vous l’avez aussi : ne partagez le rapport qu’avec des personnes de confiance.',
        incomplete: 'L’analyse ne s’est pas terminée : le rapport sera marqué comme incomplet.',
        failed: (reason: string) => `Le rapport n’a pas pu être créé : ${reason}`,
        save: 'Enregistrer dans Téléchargements',
        share: 'Partager',
        shareTitle: 'Partager le rapport',
        saved: (path: string) => `Enregistré sous ${ltr(path)}`,
      },
      resultsCard: {
        title: 'Résultats de votre ordinateur',
        compared: 'Comparé le',
        inResults: 'Dans les résultats',
        show: 'Afficher les résultats',
        how: 'Dans FileTwin sur l’ordinateur, choisissez « Enregistrer pour le téléphone ». Copiez ce fichier sur ce téléphone, puis ouvrez-le ici.',
        opening: 'Ouverture des résultats…',
        openNewer: 'Ouvrir des résultats plus récents',
        open: 'Ouvrir les résultats',
      },
      results: {
        title: 'Résultats',
        groups: {
          identical: 'Identique',
          probable: 'Probable',
          'not-found': 'Introuvable',
          'not-checked': 'Non vérifié',
          changed: 'Modifié',
        },
        explanations: {
          identical:
            'Le même contenu était sur votre ordinateur lors de la recherche. Vérifiez qu’une copie y est toujours avant de retirer quoi que ce soit.',
          probable:
            'Pas identique, mais probablement une autre version sur l’ordinateur, comme une copie réduite. Ouvrez-la sur l’ordinateur et comparez avant de retirer quoi que ce soit.',
          'not-found': 'Aucun fichier au contenu identique dans les dossiers parcourus.',
          'not-checked':
            'FileTwin n’a pas pu dire si ces fichiers sont sur l’ordinateur. Touchez-en un pour savoir pourquoi.',
          changed:
            'Modifié après l’analyse : les résultats ne s’appliquent plus. Analysez et comparez à nouveau.',
        },
        compared: (when: string, scanned: string) =>
          `Comparé le ${when}, avec une analyse du téléphone du ${scanned}`,
        incomplete: 'Certains dossiers de l’ordinateur n’ont pas été entièrement parcourus.',
        otherPhone: (device: string) =>
          `Aucun de ces fichiers n’est sur ce téléphone. Les résultats concernent : ${device}.`,
        missing: (count: number) =>
          f.plural(count, {
            one: `${files(count)} des résultats n’est plus sur ce téléphone, ou n’est pas partagé avec FileTwin.`,
            other: `${files(count)} des résultats ne sont plus sur ce téléphone, ou ne sont pas partagés avec FileTwin.`,
          }),
        search: 'Chercher des noms et des dossiers',
        kinds: { photos: 'Photos', videos: 'Vidéos' },
        item: (name: string, size: number, date: string) => `${name}, ${f.bytes(size)}, ${date}`,
        allFolders: 'Tous les dossiers',
        folder: (name: string, count: number, bytes: number) =>
          `${name} : ${files(count)}, ${f.bytes(bytes)}`,
        noAccess: 'FileTwin n’a pas accès à vos photos et vidéos.',
        noFiles: 'Aucun fichier',
        tab: (label: string, count: number) => `${label} : ${files(count)}`,
        suggestion: (clues: string, size: number, date: string) =>
          `${clues}. ${f.bytes(size)} sur l’ordinateur, vu le ${date}`,
        saidSame: 'Sur l’ordinateur, vous avez dit que c’est le même.',
        seen: (drive: string, date: string) => `${drive}, vu le ${date}`,
        openGallery: 'Ouvrir dans la galerie',
        drag: 'Faites glisser vers le bas pour fermer',
        reasons: {
          'empty-file': 'Le fichier est vide',
          'phone-file-unread': 'FileTwin n’a pas pu lire ce fichier pendant l’analyse',
          'different-algorithm':
            'Les deux applications n’ont pas pu comparer ce fichier. Mettez-les à jour',
          'computer-files-unread': 'Une copie possible sur l’ordinateur n’a pas pu être lue',
          'scan-incomplete': 'Une partie des dossiers choisis n’a pas été parcourue',
          'newer-version':
            'L’ordinateur a utilisé une version plus récente de FileTwin. Mettez à jour cette application',
          other: 'Ce fichier n’a pas pu être comparé',
        },
        damaged:
          'Ce fichier est endommagé ou ne vient pas de FileTwin. Copiez-le à nouveau depuis l’ordinateur.',
        newer:
          'Ce fichier a été créé par une version plus récente de FileTwin. Veuillez mettre à jour cette application.',
        notResults:
          'Ce n’est pas un fichier de résultats. Sur l’ordinateur, choisissez « Enregistrer pour le téléphone » dans FileTwin.',
        notOpened:
          'FileTwin n’a pas été autorisé à ouvrir ce fichier. Dans FileTwin, touchez « Ouvrir les résultats » et choisissez-le.',
      },
      trash: {
        title: 'Corbeille',
        intro:
          "Photos et vidéos dans la corbeille d'Android. Sélectionnez-les pour les restaurer ou les supprimer définitivement. Android les supprime définitivement à la fin du délai.",
        empty: 'La corbeille est vide.',
        daysLeft: (days: number) =>
          days < 1
            ? "Supprimé définitivement aujourd'hui"
            : f.plural(days, {
                one: `${f.count(days)} jour restant`,
                other: `${f.count(days)} jours restants`,
              }),
        move: 'Mettre à la corbeille',
        moveTitle: 'Mettre à la corbeille ?',
        moveMessage: (name: string, size: number) =>
          `${name} (${f.bytes(size)}) va dans la corbeille d'Android. Vous pouvez l'y restaurer pendant 30 jours.`,
        seen: (drive: string, date: string) => `Une copie identique était sur ${drive} le ${date}.`,
        old: (days: number) =>
          `Ces résultats datent de ${f.count(days)} jours. Vérifiez sur l'ordinateur que la copie y est toujours.`,
        moveButton: 'Déplacer',
        moved: 'Mis à la corbeille.',
        changed: "Ce fichier a changé depuis l'analyse : il n'a pas été mis à la corbeille.",
        restoreTitle: 'Restaurer ce fichier ?',
        restoreMessage: (name: string) => `${name} retourne dans son dossier et dans la galerie.`,
        restore: 'Restaurer',
        restored: 'Restauré.',
        selected: (count: number, bytes: number) =>
          f.plural(count, {
            one: `${f.count(count)} sélectionné, ${f.bytes(bytes)}`,
            other: `${f.count(count)} sélectionnés, ${f.bytes(bytes)}`,
          }),
        selectAll: 'Tout sélectionner',
        endSelection: 'Arrêter la sélection',
        moveManyMessage: (count: number, bytes: number) =>
          `${files(count)} (${f.bytes(bytes)}) vont dans la corbeille d'Android. Vous pouvez les y restaurer pendant 30 jours.`,
        seenMany: (drives: string, date: string) =>
          `Leurs copies identiques étaient sur ${drives}. La plus ancienne a été vue le ${date}.`,
        movedMany: (count: number) => `${files(count)} mis à la corbeille.`,
        leftOut: (count: number, names: string) =>
          f.plural(count, {
            one: `${files(count)} a changé depuis l'analyse et reste : ${names}`,
            other: `${files(count)} ont changé depuis l'analyse et restent : ${names}`,
          }),
        restoreManyTitle: (count: number) => `Restaurer ${files(count)} ?`,
        restoreManyMessage: 'Ils retournent dans leurs dossiers et dans la galerie.',
        restoredMany: (count: number) =>
          f.plural(count, {
            one: `${files(count)} restauré.`,
            other: `${files(count)} restaurés.`,
          }),
        deleteTitle: 'Supprimer définitivement ?',
        deleteMessage: (count: number, bytes: number) =>
          f.plural(count, {
            one: `${files(count)} (${f.bytes(bytes)}) sera supprimé définitivement. Impossible d'annuler.`,
            other: `${files(count)} (${f.bytes(bytes)}) seront supprimés définitivement. Impossible d'annuler.`,
          }),
        deleteButton: 'Supprimer définitivement',
        deleted: (count: number) =>
          f.plural(count, {
            one: `${files(count)} supprimé définitivement.`,
            other: `${files(count)} supprimés définitivement.`,
          }),
      },
      overview: {
        title: 'Ce qui prend de la place',
        intro: 'Photos et vidéos seulement. Touchez un fichier pour l’ouvrir dans votre galerie.',
        tabs: { largest: 'Les plus grands', folders: 'Dossiers', years: 'Années' },
        mainFolder: 'Dossier principal',
        smaller: (count: number) =>
          f.plural(count, {
            one: `Et ${f.count(count)} dossier plus petit`,
            other: `Et ${f.count(count)} dossiers plus petits`,
          }),
        none: 'Aucune photo ni vidéo',
        bar: (label: string, count: number, bytes: number) =>
          `${label} : ${files(count)}, ${f.bytes(bytes)}`,
        video: 'Vidéo',
        results: {
          identical: 'Copie identique sur l’ordinateur',
          probable: 'Probablement une autre version sur l’ordinateur',
          'not-found': 'Introuvable sur l’ordinateur',
          'not-checked': 'Non vérifié sur l’ordinateur',
        },
      },
      settings: {
        title: 'Paramètres',
        appearanceNote: 'Auto suit le thème sombre d’Android.',
        languageNote: 'Automatique suit la langue d’Android.',
        restartTitle: 'Redémarrer FileTwin ?',
        restartMessage:
          'L’arabe se lit de droite à gauche : FileTwin redémarre pour changer le sens de l’écran.',
        restart: 'Redémarrer',
        whileScanning: 'La langue pourra être changée à la fin de l’analyse.',
        permissions: {
          title: 'Autorisations',
          photos: 'Photos et vidéos',
          locations: 'Localisation des photos',
          notifications: 'Notifications',
          access: { full: 'Toutes', partial: 'Certaines', none: 'Non autorisé' },
          allowed: 'Autorisée',
          notAllowed: 'Non autorisée',
          on: 'Activées',
          off: 'Désactivées',
          why: 'FileTwin a besoin des photos et vidéos d’origine, avec leurs lieux, pour les lire exactement. Les lieux ne vont jamais dans un rapport. Les notifications montrent une analyse qui continue en arrière-plan.',
          openSettings: 'Ouvrir les paramètres Android',
          turnOn: 'Activer les notifications',
        },
        saved: {
          title: 'Données enregistrées',
          intro:
            'FileTwin se souvient de ce qu’il a lu : la prochaine analyse ne lit que les fichiers nouveaux ou modifiés.',
          files: 'Fichiers connus',
          filesValue: (known: number, read: number) => `${f.count(known)}, ${f.count(read)} lus`,
          size: 'Taille de ce qui a été lu',
          results: 'Résultats de l’ordinateur',
          temporary: 'Fichiers temporaires',
          none: 'Aucun',
          forgetFiles: 'Oublier les fichiers lus',
          forgetFilesTitle: 'Oublier les fichiers lus par FileTwin ?',
          forgetFilesMessage:
            'La prochaine analyse relira chaque photo et vidéo, ce qui peut prendre du temps. Vos photos et vidéos ne sont pas modifiées.',
          forget: 'Oublier',
          forgetFilesDone: 'FileTwin a oublié les fichiers lus.',
          removeResults: 'Retirer les résultats de l’ordinateur',
          removeResultsTitle: 'Retirer les résultats de l’ordinateur ?',
          removeResultsMessage:
            'Vous pourrez les rouvrir depuis le fichier enregistré par l’ordinateur.',
          remove: 'Retirer',
          removeResultsDone: 'Les résultats de l’ordinateur ont été retirés.',
          clearTemporary: 'Effacer les fichiers temporaires',
          clearTemporaryTitle: 'Effacer les fichiers temporaires ?',
          clearTemporaryMessage:
            'Les copies de rapports faites pour enregistrer ou partager sont effacées. Les rapports déjà enregistrés dans Téléchargements restent.',
          clear: 'Effacer',
          clearTemporaryDone: 'Les fichiers temporaires ont été effacés.',
          note: 'Chaque action demande d’abord. Aucune ne modifie vos photos et vidéos.',
        },
        about: {
          title: 'À propos de FileTwin',
          version: 'Version',
          text: 'FileTwin trouve lesquelles de vos photos et vidéos sont déjà sur votre ordinateur. Il ne modifie et ne déplace jamais aucun fichier, et ne supprime que les fichiers identiques que vous choisissez, dans la corbeille, après vous avoir demandé.',
          offline:
            'Il n’a pas accès à internet. Un rapport ou un fichier de résultats ne quitte le téléphone que lorsque vous l’enregistrez ou le partagez.',
        },
        licences: {
          title: 'Licences',
          intro: (count: number) =>
            `FileTwin est construit avec ${f.count(count)} bibliothèques et composants. Leurs licences peuvent être lues ici.`,
          show: 'Afficher les licences',
        },
        help: {
          title: 'Aide',
          intro:
            'Pour signaler un problème, partagez ces détails avec votre message. Ils contiennent des versions et des nombres, mais aucun nom de fichier ou de dossier.',
          share: 'Partager les détails techniques',
        },
      },
      errors: {
        noAccess: 'FileTwin n’a pas accès à vos photos et vidéos.',
        nothingScanned: 'Rien n’a encore été analysé.',
        running: 'Une analyse est en cours.',
        cannotOpen: 'Android n’a pas pu ouvrir le fichier.',
        cannotCreate: 'Android n’a pas pu créer le fichier.',
        tooLarge: 'Le fichier est trop volumineux.',
        cannotSaveResults: 'Les résultats n’ont pas pu être enregistrés.',
        noList: 'Android n’a pas donné la liste des photos et vidéos.',
        noFile: 'Android n’a donné aucun fichier.',
      },
    },
  };
};
