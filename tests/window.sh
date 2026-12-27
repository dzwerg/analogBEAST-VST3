set -eu
export WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1
build/windowtest "$1/Contents/x86_64-linux/analogBEAST.so" &
pid=$!
trap 'kill "$pid" || true' EXIT
sleep 2
shot(){ sleep 1; import -window root -crop 1200x850+0+0 "$1.png"; }
click(){ xdotool mousemove "$1" "$2" click 1; }
for pass in {1..40}; do
 shot instrument
 if test "$(convert instrument.png -format %k info:)" -gt 300; then break; fi
done
test "$(convert instrument.png -format %k info:)" -gt 300
xdotool windowfocus "$(xdotool search --onlyvisible --name "^analogBEAST Host$"|head -1)"
click 708 56
sleep 1; shot next
! cmp -s instrument.png next.png || exit 1
click 848 123
xdotool mousemove 515 740 mousedown 1
sleep 2; shot spectrum
xdotool mouseup 1
xdotool mousemove 699 288 mousedown 1
shot filter
xdotool mouseup 1 key Escape
click 889 56
xdotool mousemove 10 5
shot teacher
click 681 105
xdotool mousemove 10 5
shot studio
# The keyboard must return after leaving the lesson.
test "$(convert studio.png -crop 800x110+200+660 -format %k info:)" -gt 20
kill -0 "$pid"
