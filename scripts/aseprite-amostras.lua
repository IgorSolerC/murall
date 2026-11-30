-- As amostras de src/app/testing/aseprite-amostras.ts: Aseprite -b --script-param dir=PASTA --script scripts/aseprite-amostras.lua
local dir = app.params["dir"]
-- rgba com tudo
local s = Sprite(32, 24, ColorMode.RGB)
s.layers[1].name = "Fundo"
local function paint(cel, f) for y=0,cel.image.height-1 do for x=0,cel.image.width-1 do local c=f(x,y); if c then cel.image:drawPixel(x,y,c) end end end end
paint(s.cels[1] or s:newCel(s.layers[1],1), function(x,y) return app.pixelColor.rgba((x*8)%256,(y*10)%256,120,255) end)
local g = s:newGroup(); g.name="Grupo Ção"; g.opacity=180
local a = s:newLayer(); a.name="Multiplica"; a.parent=g; a.blendMode=BlendMode.MULTIPLY; a.opacity=200
local ia=Image(16,10,ColorMode.RGB); for y=0,9 do for x=0,15 do ia:drawPixel(x,y,app.pixelColor.rgba(255,80+x*10,40,100+y*15)) end end
s:newCel(a,1,ia,Point(5,-3))
local modes={BlendMode.SCREEN,BlendMode.OVERLAY,BlendMode.DARKEN,BlendMode.LIGHTEN,BlendMode.COLOR_DODGE,BlendMode.COLOR_BURN,BlendMode.HARD_LIGHT,BlendMode.SOFT_LIGHT,BlendMode.DIFFERENCE,BlendMode.EXCLUSION,BlendMode.HSL_HUE,BlendMode.HSL_SATURATION,BlendMode.HSL_COLOR,BlendMode.HSL_LUMINOSITY,BlendMode.ADDITION,BlendMode.SUBTRACT,BlendMode.DIVIDE}
for i,m in ipairs(modes) do local l=s:newLayer(); l.name="m"..i; l.blendMode=m; l.opacity=255-i*5; local im=Image(12,9,ColorMode.RGB); for y=0,8 do for x=0,11 do im:drawPixel(x,y,app.pixelColor.rgba((x*37+i*11)%256,(y*53+i*7)%256,(x*y*9+i)%256,(x*31+y*17+60)%256)) end end; s:newCel(l,1,im,Point((i*5)%24,(i*7)%18)) end
local h=s:newLayer(); h.name="Escondida"; h.isVisible=false; s:newCel(h,1,ia,Point(0,0))
s:newEmptyFrame(); s:newFrame(1); s.frames[2].duration=0.25
local t=s:newTag(1,2); t.name="andar"; t.color=Color{r=255,g=0,b=0}; 
local sl=s:newSlice(Rectangle(2,3,8,9)); sl.name="fatia"; sl.center=Rectangle(1,1,3,3); sl.data="dado da fatia"
a.data="dado da camada"; s.data="dado do sprite"; a.color=Color{r=1,g=2,b=3}
s:saveAs(dir.."/tudo.aseprite"); app.command.SaveFileCopyAs{filename=dir.."/tudo.png", ui=false}
local c=Sprite{fromFile=dir.."/tudo.aseprite"}; while #c.frames>1 do c:deleteFrame(2) end; c:saveCopyAs(dir.."/tudo-f1.png")
-- indexado com fundo e tilemap
local q=Sprite(16,16,ColorMode.INDEXED); local p=Palette(8); for i=0,7 do p:setColor(i,Color{r=i*30,g=255-i*30,b=i*13}) end; q:setPalette(p)
local im=Image(16,16,ColorMode.INDEXED); for y=0,15 do for x=0,15 do im:drawPixel(x,y,(x+y)%8) end end
q:newCel(q.layers[1],1,im); q:newFrame(); q:saveAs(dir.."/indexado.aseprite"); local qc=Sprite{fromFile=dir.."/indexado.aseprite"}; qc:deleteFrame(2); qc:saveCopyAs(dir.."/indexado-f1.png")
app.sprite=q; app.command.BackgroundFromLayer(); q:saveAs(dir.."/fundo.aseprite"); local qb=Sprite{fromFile=dir.."/fundo.aseprite"}; qb:deleteFrame(2); qb:saveCopyAs(dir.."/fundo-f1.png")
local gq=Sprite(10,10,ColorMode.GRAY); local gi=Image(10,10,ColorMode.GRAY); for y=0,9 do for x=0,9 do gi:drawPixel(x,y,app.pixelColor.graya(x*25,y*28)) end end; gq:newCel(gq.layers[1],1,gi); gq:saveAs(dir.."/cinza.aseprite"); gq:saveCopyAs(dir.."/cinza-f1.png")
-- tilemap
local tq=Sprite(32,32,ColorMode.RGB); app.sprite=tq; app.command.NewLayer{tilemap=true,gridBounds=Rectangle(0,0,8,8),name="Ladrilhos"}
local tl=tq.layers[2]; local ts=tl.tileset; for k=1,3 do local tile=tq:newTile(ts); for y=0,7 do for x=0,7 do tile.image:drawPixel(x,y,app.pixelColor.rgba(k*80,x*30,y*30,(x+y==k) and 0 or 255)) end end end
local tm=Image(4,4,ColorMode.TILEMAP); for y=0,3 do for x=0,3 do local fl=0; if x==1 then fl=0x20000000 elseif x==2 then fl=0x40000000 elseif x==3 then fl=0x80000000 end; tm:drawPixel(x,y,app.pixelColor.tile((x+y)%4, fl)) end end
tq:newCel(tl,1,tm,Point(0,0)); tq:saveAs(dir.."/ladrilhos.aseprite"); tq:saveCopyAs(dir.."/ladrilhos-f1.png")
print("feito")
