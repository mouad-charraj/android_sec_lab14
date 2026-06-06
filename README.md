# Lab 14 - Bypass Root Detection Android

## Informations

- Auteur : CHARRAJ Mouad
- Alias : ZERO-XR7
- Copyright : © 2026 CHARRAJ Mouad / ZERO-XR7. Tous droits réservés.
- Usage : support de lab personnel et académique.

## Objectif

Ce lab consiste a contourner une detection root sur Android avec Frida. L'application cible utilisee est `owasp.mstg.uncrackable1` sur un emulateur Android.

Le bypass est fait dynamiquement avec un script Frida `hooks.js`. Le script intercepte des verifications courantes comme la presence de `su`, `busybox`, certains packages root, les appels `Runtime.exec`, les checks RootBeer et plusieurs appels natifs comme `access`, `open`, `stat` et `readlink`.

## Preparation de l'environnement

L'architecture de l'emulateur a d'abord ete verifiee avec ADB.

![Architecture CPU](screens/01-architecture-cpu.png)

Le resultat montre une architecture `x86`, ce qui permet de choisir le bon `frida-server` pour l'emulateur.

Le serveur Frida a ensuite ete lance sur l'appareil Android.

![Lancement frida-server](screens/02-frida-server-start.png)

Les ports Frida ont ete rediriges avec ADB pour permettre la communication entre le PC et l'emulateur.

![ADB forward](screens/03-adb-forward.png)

La commande `frida-ps -Uai` confirme que Frida communique correctement avec l'emulateur et liste les applications installees. L'application cible `owasp.mstg.uncrackable1` apparait dans la liste.

![frida-ps](screens/04-frida-ps.png)

## Injection du script Frida

Le script `hooks.js` a ete injecte dans l'application avec la commande suivante:

```powershell
frida -U -f owasp.mstg.uncrackable1 -l hooks.js
```

La version utilisee de Frida ne reconnait pas l'option `--no-pause`, donc la commande a ete lancee sans cette option. Frida reprend automatiquement le thread principal apres le spawn de l'application.

![Execution des hooks](screens/05-frida-hooks.png)

Les logs montrent que les hooks natifs et Java sont installes:

- hooks natifs: `open`, `openat`, `access`, `stat`, `lstat`, `fopen`, `readlink`
- hooks Java: `Build.TAGS`, `SystemProperties`, `File.exists`, `Runtime.exec`, `ProcessBuilder`, `PackageManager`

Les logs montrent aussi que plusieurs chemins root sont bloques, par exemple:

```text
/sbin/su
/system/bin/su
/system/xbin/su
/system/app/Superuser.apk
```

## Resultat

L'injection Frida fonctionne correctement sur `owasp.mstg.uncrackable1`. Les verifications root basees sur les fichiers `su`, les commandes systeme et certains appels natifs sont interceptees par le script.

Il n'y a pas de capture applicative avant/apres dans le dossier `screens`, donc la preuve disponible repose sur les logs Frida. Ces logs montrent que l'application est lancee, que le script est injecte et que les checks root sont bloques pendant l'execution.

## Objection et Medusa

Objection n'a pas ete utilise dans cette execution. Il aurait permis de lancer un bypass automatise avec une commande comme:

```powershell
objection -g owasp.mstg.uncrackable1 explore --startup-command "android root disable"
```

Medusa n'a pas ete utilise. Le contournement a ete realise avec Frida directement, ce qui suffit pour montrer le principe du bypass dynamique dans ce lab.

## Conclusion

Le lab montre que Frida peut etre utilise pour modifier le comportement d'une application Android au moment de son execution. Sur l'application `owasp.mstg.uncrackable1`, le script `hooks.js` intercepte plusieurs mecanismes classiques de detection root et bloque les chemins ou commandes suspects.


## Informations

- Auteur : CHARRAJ Mouad
- Alias : ZERO-XR7
- Copyright : © 2026 CHARRAJ Mouad / ZERO-XR7. Tous droits réservés.
- Usage : support de lab personnel et académique.

