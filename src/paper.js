import {questions,theory} from './quiz.js'
import {$,$$,escape,formatTime} from './icons.js'
import {panel,btn} from './panels.js'
function mix(arr){
  const b=arr.slice()
  for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}
  return b
}
export function papers(){
  const qa=[]
  for(let k=0;k<4;k++)qa.push(...mix(questions.slice(8*k,8*k+8)).slice(0,k<2?3:2))
  return {questions:mix(qa),theory:mix([...theory,...mix(questions.filter(q=>!qa.includes(q))).slice(0,100-theory.length)])}
}
export function testPaper(qs,done,quit){
  const long=qs.length>10, name=long?'理论考试':'综合问答', limit=long?80:7
  const paper=qs.map(q=>({title:q[0],options:mix(q.slice(1,4)),correct:q[1],detail:q[4]}))
  const until=Date.now()+60000*(long?120:20)
  let idx=0,points=0,ended=false,confirm='',timer
  const answers=new Map()
  function draw(){
    panel(name,(long?'THEORY':'PRACTICAL / 01')+'　·　原创模拟题',
      '<div class="line"><b id="count"></b><strong class="mono" id="countdown"></strong></div><div style="padding-top:22px" id="current"></div><div class="nums"></div>',
      '<button class="secondary" id="prev">上一题</button><button class="secondary" id="next">下一题</button><button class="primary" id="hand">提交试卷</button>',()=>check('quit'),false,()=>clearInterval(timer))
    for(let i=0;i<paper.length;i++){
      const b=document.createElement('button');b.textContent=i+1;b.onclick=()=>{idx=i;show()};$('.nums').appendChild(b)
    }
    $('#prev').onclick=()=>{idx--;show()};$('#next').onclick=()=>{idx++;show()}
    $('#hand').onclick=()=>answers.size===qs.length?finish():check('submit')
    show();timer=setInterval(tick,300);tick()
  }
  function tick(){
    const left=Math.ceil((until-Date.now())/1000)
    if(left<=0)finish()
    else if($('#countdown'))$('#countdown').textContent='剩余 '+formatTime(left)
  }
  function check(mode){
    if(confirm===mode){if(mode==='quit'){quit()}else finish();return}
    confirm=mode
    $('#current').innerHTML='<h3>'+(mode==='quit'?'退出将结束本轮考试。':'尚有 '+(qs.length-answers.size)+' 题未答，确认提交？')+'</h3><div class="answers"><button class="secondary" id="keep">继续答题</button><button class="primary" id="sure">确认'+(mode==='quit'?'退出':'交卷')+'</button></div>'
    $('#sure').onclick=()=>check(mode);$('#keep').onclick=show
  }
  function show(){
    confirm=''
    const item=paper[idx]
    $('#count').textContent='第 '+(idx+1)+' / '+paper.length+' 题　·　已答 '+answers.size
    $('#prev').disabled=idx===0;$('#next').disabled=idx===paper.length-1
    $('#current').innerHTML='<h3>'+escape(item.title)+'</h3><div class="answers">'+item.options.map((s,i)=>'<button class="option '+(answers.get(idx)===s?'selected':'')+'"><b>'+('ABC'[i])+'</b>'+escape(s)+'</button>').join('')+'</div>'
    $$('.option').forEach((el,i)=>el.onclick=()=>{answers.set(idx,item.options[i]);show()})
    $$('.nums button').forEach((el,i)=>{el.className=(answers.has(i)?'answered ':'')+(idx===i?'on':'')})
  }
  function finish(){
    if(ended)return
    ended=true
    const wrong=[]
    paper.forEach((item,i)=>{
      if(answers.get(i)===item.correct){points++;return}
      wrong.push('<h3>'+(i+1)+'. '+escape(item.title)+'</h3><p>作答　'+escape(answers.get(i)||'未答')+'<br>正确　<strong>'+escape(item.correct)+'</strong><br>'+escape(item.detail)+'</p>')
    })
    const pass=points>=limit
    panel(name+(pass?'通过':'未通过'),'RESULT  /  '+points+' OF '+paper.length,
      '<h3>'+points+' / '+paper.length+'　·　通过线 '+limit+'</h3><div class="notice">'+(wrong.length?'错题与未答题解析':'全部回答正确')+'</div>'+wrong.join(''),
      '<button class="primary" id="paper-end">'+(pass?'继续'+(long?'综合问答':'实践飞行'):'返回考试')+'</button>',null)
    $('#paper-end').onclick=()=>done(pass,points)
  }
  draw()
}
