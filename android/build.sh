#!/usr/bin/env bash
# Run from repository root. Set BT, PLATFORM, ECJ, BUNDLETOOL, KEYSTORE, PASSFILE, OUT.
set -eu
: "${BT:?}" "${PLATFORM:?}" "${ECJ:?}" "${BUNDLETOOL:?}" "${KEYSTORE:?}" "${PASSFILE:?}" "${OUT:?}"
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
mkdir -p "$D"/{classes,dex,assets/site,res/drawable-nodpi,module/manifest} "$OUT"
cp -r android/res/* "$D/res/"
cp icons/u512.png "$D/res/drawable-nodpi/youmi.png"
cp --parents student-dictionary.js word-info.js images/lessons/*.webp lexicon/{bounds.json,*.bin,LICENSE.txt} youmi-win.webp victory.mp3 completion.css finish-learning.js youmi-heart.webp student_home.{html,css,js} lookup.html ipa.html ipa-guide.js ipa-patterns.js ipa-work.{js,css} group-study.js audio/group-syllables.json audio/patterns/*.json ipa-demo.{js,css} ipa-video/*.mp4 xiaomi-mic.webp mic.webp study-repeat.css xiaomi.webp study-repeat.js supabase-js-2.121.0.js meadow.webp forest.css portal.css index.html student_learning.html student_join.html classwork.{js,css,html} teacher_portal.html privacy.html word-{images,lookup}.js app.js manifest.webmanifest icons/u*.png audio/{ai-syllables,ipa-uk,ipa-synthesis,uk-lessons,lesson-playback,whole-words}.js audio/whole/*.mp3 images/words/*.webp "$D/assets/site/"
java -jar "$ECJ" -proc:none -1.8 -bootclasspath "$PLATFORM" -d "$D/classes" android/MainActivity.java
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --lib "$PLATFORM" --min-api 26 --output "$D/dex" "$D"/classes/com/youmiyinbiao/app/*.class
"$BT/aapt2" compile --dir "$D/res" -o "$D/res.zip"
linkapp(){ "$BT/aapt2" link -I "$PLATFORM" --manifest android/AndroidManifest.xml -A "$D/assets" "$D/res.zip" "$@"; }
linkapp -o "$D/base.apk"
(cd "$D/dex"; zip -q ../base.apk classes.dex)
"$BT/zipalign" -f 4 "$D/base.apk" "$D/aligned.apk"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass file:"$PASSFILE" --out "$OUT/Youmi-1.2.6.apk" "$D/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT/Youmi-1.2.6.apk"
linkapp --proto-format -o "$D/proto.zip"
(cd "$D/module"; unzip -q ../proto.zip; mv AndroidManifest.xml manifest/; cp -r ../dex .; zip -qr ../module.zip .)
java -jar "$BUNDLETOOL" build-bundle --modules="$D/module.zip" --output="$D/app.aab"
java -m jdk.jartool/sun.security.tools.jarsigner.Main -keystore "$KEYSTORE" -storepass:file "$PASSFILE" -signedjar "$OUT/Youmi-1.2.6.aab" "$D/app.aab" youmi
java -jar "$BUNDLETOOL" validate --bundle="$OUT/Youmi-1.2.6.aab"
