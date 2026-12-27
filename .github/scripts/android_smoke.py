#!/usr/bin/env python3
"""Open the built paellas.net APK on an emulator and prove it really works.

Checks, in order: the APK installs; the launcher opens the hosted page (its own
text, not the offline page); the Google sign-in return link reaches the running
app without a crash; the shared updater's provider is registered with its own
class; the updater settings (UpdateActivity) render the bundled updater for
this app. Screenshots, UI dumps and logcat are kept for the workflow artifact.
"""
import re
import subprocess
import sys
import time
from pathlib import Path
from xml.etree import ElementTree

PACKAGE = 'com.inhouse.paellas'
OUT = Path('android-evidence')


# Commands that only look at the device: safe to repeat.
READ_ONLY = ('screencap', 'uiautomator', 'dumpsys', 'pidof')


def adb(*args, check=True):
    """Run adb. On a stuck emulator a command may never return: say which one and stop."""
    again = args[0] == 'pull' or (args[0] == 'shell' and args[1] in READ_ONLY)
    for attempt in range(2 if again else 1):
        try:
            return subprocess.run(['adb', *args], check=check, capture_output=True, text=True, timeout=120)
        except subprocess.TimeoutExpired:
            print('no answer in 120 s: adb', ' '.join(args), flush=True)
    raise SystemExit('The emulator does not answer to adb ' + ' '.join(args[:3]))


def screen(name, retries=3):
    """Screenshot plus the visible text from uiautomator (WebView text included).

    A busy emulator sometimes puts another app's «isn't responding» dialog
    (Pixel Launcher right after boot) over the screen: that is the system's,
    not this app's, so answer «Wait» and look again."""
    text = capture(name)
    if retries and re.search(r"isn.t responding", text) and tap_if_present(OUT / f'{name}.xml', 'Wait'):
        who = re.search(r"([^\n]{0,60}?) isn.t responding", text)
        print(f'{name}: dismissed an "isn\'t responding" dialog:', who.group(1).strip() if who else '?')
        time.sleep(3)
        return screen(name, retries - 1)
    return text


def tap_if_present(dump, label):
    try:
        tap(dump, label)
        return True
    except (SystemExit, OSError, ElementTree.ParseError):
        return False


def capture(name):
    adb('shell', 'screencap', '-p', f'/sdcard/{name}.png')
    adb('pull', f'/sdcard/{name}.png', str(OUT / f'{name}.png'))
    for _ in range(4):
        adb('shell', 'rm', '-f', '/sdcard/ui.xml', check=False)
        adb('shell', 'uiautomator', 'dump', '--compressed', '/sdcard/ui.xml', check=False)
        if adb('pull', '/sdcard/ui.xml', str(OUT / f'{name}.xml'), check=False).returncode == 0:
            try:
                root = ElementTree.parse(OUT / f'{name}.xml').getroot()
            except ElementTree.ParseError:
                continue
            text = ' '.join(node.get('text', '') + ' ' + node.get('content-desc', '') for node in root.iter('node'))
            # Text inside a button with its own accessible name (the updater's
            # check status) is not in the UI dump: add OCR of the screenshot.
            ocr = subprocess.run(['tesseract', str(OUT / f'{name}.png'), '-'], capture_output=True, text=True)
            text += ' ' + ' '.join(ocr.stdout.split())
            (OUT / f'{name}.txt').write_text(text, encoding='utf-8')
            return text
        time.sleep(3)
    return ''


def wait_for(name, pattern, seconds=90):
    deadline = time.time() + seconds
    text = ''
    while time.time() < deadline:
        text = screen(name)
        if re.search(pattern, text, re.I):
            return text
        time.sleep(4)
    raise SystemExit(f'{name}: expected {pattern!r} on screen, saw: {text[:600]!r}')


def tap(dump, label):
    for node in ElementTree.parse(dump).getroot().iter('node'):
        if label in (node.get('text', ''), node.get('content-desc', '')):
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds', '')))
            adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
            return
    raise SystemExit(f'{label!r} is not on screen')


def wait_for_network(seconds=90):
    # Right after boot the emulator can still be without internet: wait until
    # Android has a validated network before opening the app.
    deadline = time.time() + seconds
    while time.time() < deadline:
        state = adb('shell', 'dumpsys', 'connectivity', check=False).stdout
        if re.search(r'NetworkAgentInfo.*VALIDATED', state) or 'everValidated{true}' in state or 'everValidated=true' in state:
            return True
        time.sleep(3)
    print('warning: no validated network after', seconds, 's; continuing')
    return False


def open_hosted_page():
    # The offline page has its own "Reintentar": use it while the network settles.
    for attempt in range(6):
        text = screen('1-launch')
        if re.search(r'paellas', text, re.I) and 'Sin conexión' not in text and 'Sin conexion' not in text:
            return text
        if 'Reintentar' in text:
            print('offline page shown (attempt', attempt + 1, '); tapping Reintentar')
            tap(OUT / '1-launch.xml', 'Reintentar')
        time.sleep(8)
    return wait_for('1-launch', r'paellas')


def alive():
    return adb('shell', 'pidof', PACKAGE, check=False).stdout.strip() != ''


def main(apk):
    OUT.mkdir(exist_ok=True)
    adb('logcat', '-c', check=False)
    # On a slow runner the emulator's own Pixel Launcher stops responding again and
    # again, and its dialog swallows our taps. Hide system error dialogs; this app's
    # own ANRs are looked up at the end, so they still fail the test.
    adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')
    adb('install', '-r', apk)
    wait_for_network()
    adb('shell', 'am', 'start', '-W', '-n', f'{PACKAGE}/.MainActivity')
    # The hosted page, drawn by its own script: brand plus sign-in or chat.
    text = open_hosted_page()
    if 'Sin conexión' in text or 'Sin conexion' in text:
        raise SystemExit('The app showed its offline page instead of the hosted web app')

    # A stale sign-in return must be ignored by the page, never crash the app.
    adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW',
        # adb runs this through the device shell: quote the & of the query.
        '-d', "'paellas://auth?state=ci-unknown&access_token=ci'", PACKAGE)
    time.sleep(5)
    if not alive():
        raise SystemExit('The app died on the sign-in return link')
    wait_for('2-after-auth-link', r'paellas', 30)

    packages = adb('shell', 'dumpsys', 'package', PACKAGE).stdout
    (OUT / 'dumpsys-package.txt').write_text(packages, encoding='utf-8')
    # FROZEN installer rule: .update-provider has the updater's own class.
    if not re.search(r'com\.inhouse\.services\.updater\.UpdateFileProvider', packages) \
            or f'{PACKAGE}.update-provider' not in packages:
        raise SystemExit('The update provider is not registered with UpdateFileProvider')
    if 'android.permission.REQUEST_INSTALL_PACKAGES' not in packages:
        raise SystemExit('REQUEST_INSTALL_PACKAGES is missing')
    if 'android.permission.CAMERA' not in packages:
        raise SystemExit('CAMERA is missing for the ticket reader')

    # The updater settings are not exported; the emulator's root shell opens them
    # the way the profile menu's "Actualizaciones" does.
    adb('root', check=False)
    time.sleep(3)
    adb('wait-for-device')
    adb('shell', 'am', 'start', '-W', '-n', f'{PACKAGE}/com.inhouse.services.updater.UpdateActivity',
        '--ez', 'settings', 'true')
    wait_for('3-updater-settings', r'Check for updates', 60)
    text = wait_for('3-updater-settings', r'paellas', 30)
    if not re.search(r'Version B', text):
        raise SystemExit('The updater settings do not show the A/B channels')
    # A manual check reads this repository's channel catalog (B by default).
    # A system "isn't responding" dialog can swallow the tap: repeat it while there is no answer.
    answer = r'No releases on version|up to date|newer than version|Update available|Could not check'
    text = ''
    for attempt in range(4):
        tap(OUT / '3-updater-settings.xml', 'Check for updates')
        time.sleep(4)
        text = screen('4-updater-checked')
        if re.search(answer, text, re.I):
            break
        print('no answer yet after tap', attempt + 1)
    else:
        text = wait_for('4-updater-checked', answer, 60)
    if 'Could not check' in text:
        raise SystemExit('The updater could not read updates/B.json from this repository')
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
    time.sleep(2)

    log = adb('logcat', '-d').stdout
    (OUT / 'logcat.txt').write_text(log, encoding='utf-8')
    # Only crashes of the app itself: test tools such as uiautomator (process
    # UiAutomation) sometimes crash on the emulator, and that is not ours.
    lines = log.splitlines()
    crashes = [line for k, line in enumerate(lines) if 'FATAL EXCEPTION' in line
               and any(f'Process: {PACKAGE}' in after for after in lines[k + 1:k + 3])]
    if crashes:
        raise SystemExit('The app crashed: ' + ' | '.join(crashes[:5]))
    anrs = adb('shell', 'dumpsys', 'dropbox', '--print', 'data_app_anr').stdout
    (OUT / 'app-anr.txt').write_text(anrs, encoding='utf-8')
    if f'Process: {PACKAGE}' in anrs:
        raise SystemExit('The app stopped responding: ' + ' '.join(anrs.split())[:600])
    if not alive():
        raise SystemExit('The app is no longer running')
    print('Android smoke test passed')


if __name__ == '__main__':
    try:
        main(sys.argv[1])
    finally:
        OUT.mkdir(exist_ok=True)
        log = adb('logcat', '-d', check=False).stdout
        (OUT / 'logcat.txt').write_text(log, encoding='utf-8')
        # Say whose fault a slow screen is: this app's or the emulator's own.
        lines = log.splitlines()
        for k, line in enumerate(lines):
            if 'ANR in ' in line:
                print('\n'.join(lines[k:k + 14]))
