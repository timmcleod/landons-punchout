# Builds build/punchout.nes and the web version in dist/.
ROM = build/punchout.nes
ART = $(wildcard art/*.mjs fighters/*.txt scenes/*.txt) assets/font.txt tools/build-assets.mjs tools/pixels.mjs tools/draw.mjs tools/art.mjs
OBJECTS = $(patsubst %,build/%.o,crt0 nes main fight hud screens sound music music_data assets)

all: $(ROM) dist/index.html

# Also writes assets.s and chr.bin.
build/assets.h: $(ART) build/songs.h
	node tools/build-assets.mjs

# Also writes music_data.s.
build/songs.h: songs $(wildcard songs/*.txt) tools/build-music.mjs tools/art.mjs
	mkdir -p build
	node tools/build-music.mjs

build/music_data.o: build/songs.h
	ca65 -g -o $@ build/music_data.s

build/assets.o: build/assets.h
	ca65 -g -o $@ build/assets.s

build/music.o: src/music.s
	ca65 -g -o $@ src/music.s

build/%.o: src/%.c build/songs.h $(wildcard src/*.h) build/assets.h
	cc65 -t nes -Oirs -Cl -g -o build/$*.s $<
	ca65 -g -o $@ build/$*.s

build/crt0.o: src/crt0.s build/assets.h
	ca65 -g -o $@ src/crt0.s

$(ROM): nes.cfg $(OBJECTS)
	ld65 -C nes.cfg -o $@ -Ln build/labels.txt -m build/map.txt $(OBJECTS) nes.lib

dist/index.html: $(ROM) web/index.html web/player.js tools/build-web.mjs tools/icon.mjs node_modules
	node tools/build-web.mjs

node_modules: package.json
	npm install --no-fund --no-audit
	@touch node_modules

clean:
	rm -rf build dist

.PHONY: all clean
