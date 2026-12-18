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
        promise: 'FileTwin ne modifie ni ne supprime jamais vos fichiers.',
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
        sortBy: 'Trier par',
        sort: {
          path: 'Dossier',
          size: "Les plus grands d'abord",
          date: "Les plus récents d'abord",
        },
        saveForPhone: 'Enregistrer pour le téléphone',
        saveTable: 'Enregistrer en tableau',
        saved: (path: string) => `Enregistré sous ${ltr(path)}`,
        savedForPhone: (path: string) =>
          `Enregistré sous ${ltr(path)}. Copiez-le sur votre téléphone et ouvrez-le dans FileTwin.`,
        showInFolder: 'Afficher dans le dossier',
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
            'Il ne fait que constater. Il ne modifie, ne déplace et ne supprime jamais aucun fichier.',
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
  };
};
