/* HU тренер — звуковой движок на живых сэмплах (V1.46).
   Web Audio API: AudioContext + AudioBuffer (не new Audio()).
   Сэмплы лежат рядом со страницей в папке sounds/. Если файла нет — звук просто молчит (один тихий console.warn).
   Глобальный объект: window.sound — play(name, volume), toggleMute(), muted. */
(function(){
  'use strict';
  var NAMES=['deal','check','call','raise','fold','pot'];
  var DIR='sounds/', EXT='.mp3', DEF_VOL=0.8, MUTE_KEY='hu_muted';

  function readMuted(){try{return localStorage.getItem(MUTE_KEY)==='1';}catch(e){return false;}}
  function writeMuted(v){try{localStorage.setItem(MUTE_KEY,v?'1':'0');}catch(e){}}

  var SoundManager={
    ctx:null,
    master:null,
    buffers:{},          // name -> AudioBuffer (только успешно загруженные)
    loading:false,
    muted:readMuted(),

    // создаёт AudioContext и грузит все сэмплы; вызывается при первом касании экрана
    init:function(){
      if(this.ctx||this.loading) return;
      var AC=window.AudioContext||window.webkitAudioContext;
      if(!AC){console.warn('[sound] Web Audio API недоступен — звук выключен');return;}
      try{this.ctx=new AC();}catch(e){console.warn('[sound] не удалось создать AudioContext');return;}
      this.master=this.ctx.createGain();this.master.gain.value=1;this.master.connect(this.ctx.destination);
      this.loading=true;
      var self=this, missing=[], left=NAMES.length;
      NAMES.forEach(function(n){
        self._load(n).then(function(ok){if(!ok)missing.push(n);}).then(function(){
          if(--left===0){self.loading=false;
            if(missing.length) console.warn('[sound] нет или не читаются сэмплы: '+missing.map(function(m){return DIR+m+EXT;}).join(', ')+' — эти звуки будут без звука');}
        });
      });
    },

    _load:function(name){
      var self=this;
      if(!window.fetch) return Promise.resolve(false);
      return fetch(DIR+name+EXT).then(function(r){
        if(!r.ok) throw 0;
        return r.arrayBuffer();
      }).then(function(ab){
        // decodeAudioData: в старом Safari только через колбэки
        return new Promise(function(res,rej){
          var p=self.ctx.decodeAudioData(ab,res,rej);
          if(p&&p.then) p.then(res,rej);
        });
      }).then(function(buf){self.buffers[name]=buf;return true;})
        .catch(function(){return false;});
    },

    // name — имя сэмпла, volume — 0..1 (по умолчанию 0.8)
    play:function(name,volume){this.playAt(name,0,volume);},

    // то же с задержкой в мс. Время считается по часам звуковой карты, а не setTimeout:
    // пока бот думает (страница занята расчётом), звуки не сбиваются в кучу и идут ровно.
    playAt:function(name,delayMs,volume){
      if(this.muted||!this.ctx) return;
      var buf=this.buffers[name]; if(!buf) return;
      try{
        if(this.ctx.state==='suspended') this.ctx.resume();
        var src=this.ctx.createBufferSource();
        src.buffer=buf;
        src.playbackRate.value=0.96+Math.random()*0.08;   // микро-рандом питча 0.96–1.04
        var g=this.ctx.createGain();
        var v=typeof volume==='number'&&isFinite(volume)?volume:DEF_VOL;
        g.gain.value=Math.max(0,Math.min(1,v));
        src.connect(g);g.connect(this.master);
        src.start(this.ctx.currentTime+Math.max(0,delayMs||0)/1000);
      }catch(e){}
    },

    // несколько одинаковых звуков подряд (флоп: 3 карты с интервалом 80–100 мс)
    playSeq:function(name,count,gapMs,startMs,volume){
      var t=startMs||0;
      for(var i=0;i<count;i++){this.playAt(name,t,volume);t+=gapMs+Math.random()*20;}
    },

    toggleMute:function(){
      this.muted=!this.muted;writeMuted(this.muted);
      if(!this.muted){this.init(); if(this.ctx&&this.ctx.state==='suspended') try{this.ctx.resume();}catch(e){}}
      return this.muted;
    }
  };

  // предзагрузка при первом взаимодействии с экраном — обход ограничений автоплея
  document.addEventListener('pointerdown',function(){SoundManager.init();},{once:true,capture:true});

  window.sound=SoundManager;
})();
