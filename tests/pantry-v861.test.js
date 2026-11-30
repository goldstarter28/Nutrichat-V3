const test=require('node:test'),a=require('node:assert/strict'),P=require('../pantry-v86');
test('possessive',()=>a.equal(P.classify('Aggiungi alla mia dispensa 500 g di pasta').kind,'pantry'));
test('shopping creation',()=>a.equal(P.classify('Crea una lista della spesa con 1 kg di farina, senza sottrarre quello che ho in dispensa').body,'1 kg di farina'));
test('generic ingredient excludes dishes',()=>a.equal(P.preferred('riso',[{name:'Riso al sugo di pomodoro'},{name:'Riso Basmati, cotto, bollito'},{name:'Riso, brillato'}]).name,'Riso, brillato'));
test('mixed exceptions',()=>{const l={items:[{foodId:'f',name:'farina',grams:1000},{foodId:'b',name:'burro',grams:250},{foodId:'r',name:'riso',grams:500}]};a.deepEqual(P.transferSelection(l,'tutto tranne il burro, ma di farina ho comprato soltanto 500 g'),[{foodId:'f',grams:500},{foodId:'r',grams:500}]);});
