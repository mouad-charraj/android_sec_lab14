// Lab 14 - Root detection bypass hooks
// Usage:
//   frida -U -f PACKAGE_CIBLE -l hooks.js --no-pause
// If spawn crashes, open the app first then use:
//   frida -U -n NOM_PROCESSUS -l hooks.js

'use strict';

const ROOT_PATHS = [
  '/system/bin/su',
  '/system/xbin/su',
  '/sbin/su',
  '/system/su',
  '/vendor/bin/su',
  '/su/bin/su',
  '/system/app/Superuser.apk',
  '/system/app/SuperSU.apk',
  '/system/bin/busybox',
  '/system/xbin/busybox',
  '/data/local/xbin/su',
  '/data/local/bin/su',
  '/data/local/su'
];

const ROOT_PACKAGES = [
  'com.noshufou.android.su',
  'com.noshufou.android.su.elite',
  'eu.chainfire.supersu',
  'com.koushikdutta.superuser',
  'com.thirdparty.superuser',
  'com.topjohnwu.magisk',
  'io.github.vvb2060.magisk',
  'com.kingroot.kinguser',
  'com.kingo.root'
];

function lower(value) {
  try { return String(value).toLowerCase(); } catch (_) { return ''; }
}

function isRootPath(path) {
  if (!path) return false;
  const p = String(path);
  if (ROOT_PATHS.indexOf(p) !== -1) return true;
  return p.indexOf('/su') !== -1 || p.indexOf('magisk') !== -1 || p.indexOf('busybox') !== -1;
}

function isRootCommand(cmd) {
  const s = lower(Array.isArray(cmd) ? cmd.join(' ') : cmd);
  if (!s) return false;
  return s === 'su' ||
    s.startsWith('su ') ||
    s.indexOf(' which su') !== -1 ||
    s.indexOf('which su') === 0 ||
    s.indexOf(' busybox') !== -1 ||
    s.indexOf(' getprop ro.debuggable') !== -1 ||
    s.indexOf(' getprop ro.secure') !== -1 ||
    s.indexOf('magisk') !== -1;
}

function readCStringSafe(ptrValue) {
  try {
    if (!ptrValue || ptrValue.isNull()) return null;
    return ptrValue.readCString();
  } catch (_) {
    return null;
  }
}

function installJavaHooks() {
  Java.perform(function () {
    console.log('[+] Installing Java root bypass hooks');

    try {
      const Build = Java.use('android.os.Build');
      Build.TAGS.value = 'release-keys';
      console.log('[+] Build.TAGS -> release-keys');
    } catch (e) {
      console.log('[-] Build.TAGS hook failed: ' + e);
    }

    try {
      const SystemProperties = Java.use('android.os.SystemProperties');
      const getString = SystemProperties.get.overload('java.lang.String');
      getString.implementation = function (key) {
        const k = lower(key);
        if (k === 'ro.build.tags') return 'release-keys';
        if (k === 'ro.debuggable') return '0';
        if (k === 'ro.secure') return '1';
        return getString.call(this, key);
      };

      const getStringDef = SystemProperties.get.overload('java.lang.String', 'java.lang.String');
      getStringDef.implementation = function (key, def) {
        const k = lower(key);
        if (k === 'ro.build.tags') return 'release-keys';
        if (k === 'ro.debuggable') return '0';
        if (k === 'ro.secure') return '1';
        return getStringDef.call(this, key, def);
      };
      console.log('[+] SystemProperties hooks installed');
    } catch (e) {
      console.log('[*] SystemProperties hooks skipped: ' + e);
    }

    try {
      const File = Java.use('java.io.File');
      const exists = File.exists.overload();
      exists.implementation = function () {
        const path = this.getAbsolutePath();
        if (isRootPath(path)) {
          console.log('[+] File.exists bypass: ' + path);
          return false;
        }
        return exists.call(this);
      };
      console.log('[+] File.exists hook installed');
    } catch (e) {
      console.log('[-] File.exists hook failed: ' + e);
    }

    try {
      const Runtime = Java.use('java.lang.Runtime');
      const JString = Java.use('java.lang.String');
      const StringArray = Java.use('[Ljava.lang.String;');

      const execString = Runtime.exec.overload('java.lang.String');
      execString.implementation = function (cmd) {
        if (isRootCommand(cmd)) {
          console.log('[+] Runtime.exec blocked: ' + cmd);
          return execString.call(this, 'echo');
        }
        return execString.call(this, cmd);
      };

      const execArray = Runtime.exec.overload('[Ljava.lang.String;');
      execArray.implementation = function (arr) {
        const js = arr ? Array.from(arr) : [];
        if (isRootCommand(js)) {
          console.log('[+] Runtime.exec blocked: ' + js.join(' '));
          const repl = StringArray.$new(1);
          repl[0] = JString.$new('echo');
          return execArray.call(this, repl);
        }
        return execArray.call(this, arr);
      };

      const execStringEnv = Runtime.exec.overload('java.lang.String', '[Ljava.lang.String;');
      execStringEnv.implementation = function (cmd, env) {
        if (isRootCommand(cmd)) {
          console.log('[+] Runtime.exec blocked: ' + cmd);
          return execStringEnv.call(this, 'echo', env);
        }
        return execStringEnv.call(this, cmd, env);
      };

      const execArrayEnv = Runtime.exec.overload('[Ljava.lang.String;', '[Ljava.lang.String;');
      execArrayEnv.implementation = function (arr, env) {
        const js = arr ? Array.from(arr) : [];
        if (isRootCommand(js)) {
          console.log('[+] Runtime.exec blocked: ' + js.join(' '));
          const repl = StringArray.$new(1);
          repl[0] = JString.$new('echo');
          return execArrayEnv.call(this, repl, env);
        }
        return execArrayEnv.call(this, arr, env);
      };

      console.log('[+] Runtime.exec hooks installed');
    } catch (e) {
      console.log('[-] Runtime.exec hooks failed: ' + e);
    }

    try {
      const ProcessBuilder = Java.use('java.lang.ProcessBuilder');
      const ArrayList = Java.use('java.util.ArrayList');
      const JString = Java.use('java.lang.String');
      const start = ProcessBuilder.start.overload();
      start.implementation = function () {
        const cmd = this.command();
        const parts = [];
        for (let i = 0; i < cmd.size(); i++) parts.push(String(cmd.get(i)));
        if (isRootCommand(parts)) {
          console.log('[+] ProcessBuilder blocked: ' + parts.join(' '));
          const safe = ArrayList.$new();
          safe.add(JString.$new('echo'));
          this.command(safe);
        }
        return start.call(this);
      };
      console.log('[+] ProcessBuilder hook installed');
    } catch (e) {
      console.log('[*] ProcessBuilder hook skipped: ' + e);
    }

    try {
      const PackageManager = Java.use('android.app.ApplicationPackageManager');
      const getPackageInfo = PackageManager.getPackageInfo.overload('java.lang.String', 'int');
      getPackageInfo.implementation = function (pkg, flags) {
        if (ROOT_PACKAGES.indexOf(String(pkg)) !== -1) {
          console.log('[+] PackageManager blocked root package: ' + pkg);
          pkg = 'not.found.package.' + pkg;
        }
        return getPackageInfo.call(this, pkg, flags);
      };
      console.log('[+] PackageManager hook installed');
    } catch (e) {
      console.log('[*] PackageManager hook skipped: ' + e);
    }

    try {
      const RootBeer = Java.use('com.scottyab.rootbeer.RootBeer');
      RootBeer.isRooted.implementation = function () {
        console.log('[+] RootBeer.isRooted -> false');
        return false;
      };
      RootBeer.isRootedWithoutBusyBoxCheck.implementation = function () {
        console.log('[+] RootBeer.isRootedWithoutBusyBoxCheck -> false');
        return false;
      };
      console.log('[+] RootBeer hooks installed');
    } catch (e) {
      console.log('[*] RootBeer not found or partially unsupported');
    }

    console.log('[+] Java hooks ready');
  });
}

function findNativeExport(name) {
  const attempts = [
    function () { return (typeof Module.findGlobalExportByName === 'function') ? Module.findGlobalExportByName(name) : null; },
    function () { return (typeof Module.getGlobalExportByName === 'function') ? Module.getGlobalExportByName(name) : null; },
    function () { return (typeof Module.findExportByName === 'function') ? Module.findExportByName(null, name) : null; },
    function () { return (typeof Module.getExportByName === 'function') ? Module.getExportByName(null, name) : null; }
  ];

  for (let i = 0; i < attempts.length; i++) {
    try {
      const addr = attempts[i]();
      if (addr) return addr;
    } catch (_) {}
  }

  return null;
}

function hookNativeFunction(name, pathIndex, failValue) {
  const addr = findNativeExport(name);
  if (!addr) {
    console.log('[*] Native export not found: ' + name);
    return;
  }

  Interceptor.attach(addr, {
    onEnter: function (args) {
      const path = readCStringSafe(args[pathIndex]);
      if (path && isRootPath(path)) {
        this.block = true;
        this.path = path;
      }
    },
    onLeave: function (retval) {
      if (this.block) {
        console.log('[+] Native ' + name + ' blocked: ' + this.path);
        retval.replace(failValue);
      }
    }
  });

  console.log('[+] Native hook installed: ' + name);
}

function installNativeHooks() {
  console.log('[+] Installing native root bypass hooks');
  hookNativeFunction('open', 0, ptr(-1));
  hookNativeFunction('openat', 1, ptr(-1));
  hookNativeFunction('access', 0, ptr(-1));
  hookNativeFunction('stat', 0, ptr(-1));
  hookNativeFunction('lstat', 0, ptr(-1));
  hookNativeFunction('fopen', 0, ptr(0));
  hookNativeFunction('readlink', 0, ptr(-1));
}

setImmediate(function () {
  installNativeHooks();

  if (Java.available) {
    installJavaHooks();
  } else {
    console.log('[-] Java runtime is not available');
  }
});


