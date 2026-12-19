"""Study plans and sessions share the application profile guard."""
import json
from fastapi import APIRouter, HTTPException
from .database import Database, now
from .learning_events import record_event
from .schemas import StudyPlanCreate, StudySessionEvent
from .study_planner import build_plan
from .time_utils import local_day_iso


def study_router(db: Database, user) -> APIRouter:
    router = APIRouter()

    @router.post('/api/study-plans')
    def create_study_plan(value:StudyPlanCreate):
        user(value.profile_id)
        quiz_rows=db.all('SELECT result FROM quiz_results WHERE user_id=? ORDER BY id DESC LIMIT 30',(value.profile_id,))
        cards=db.all('SELECT question,answer,due,interval FROM flashcards WHERE user_id=?',(value.profile_id,))
        try:
            plan=build_plan(value.subject,value.topics,value.deadline,value.minutes_per_day,value.level,value.goal,quiz_rows,cards,db.progress(value.profile_id))
        except ValueError as exc:
            raise HTTPException(422,str(exc))
        pid=db.execute('INSERT INTO study_plans(user_id,subject,goal,deadline,minutes_per_day,level,topics,plan,created) VALUES(?,?,?,?,?,?,?,?,?)',
            (value.profile_id,value.subject,value.goal,value.deadline,value.minutes_per_day,value.level,json.dumps(value.topics,ensure_ascii=False),json.dumps(plan,ensure_ascii=False),now()))
        return {'id':pid,**plan}

    @router.get('/api/study-plans')
    def study_plans(profile_id:int=1):
        user(profile_id)
        rows=db.all('SELECT id,subject,goal,deadline,minutes_per_day,level,topics,plan,created FROM study_plans WHERE user_id=? ORDER BY id DESC LIMIT 50',(profile_id,))
        for row in rows:
            row['topics']=json.loads(row['topics']); row['plan']=json.loads(row['plan'])
        return rows

    @router.get('/api/study-plans/{pid}')
    def study_plan(pid:int,profile_id:int=1):
        user(profile_id)
        row=db.one('SELECT * FROM study_plans WHERE id=? AND user_id=?',(pid,profile_id))
        if not row: raise HTTPException(404,'No encontramos ese plan.')
        row['topics']=json.loads(row['topics']); row['plan']=json.loads(row['plan'])
        return row

    @router.post('/api/study-plans/{pid}/start')
    def start_study_plan(pid:int,profile_id:int=1):
        user(profile_id)
        row=db.one('SELECT * FROM study_plans WHERE id=? AND user_id=?',(pid,profile_id))
        if not row: raise HTTPException(404,'No encontramos ese plan.')
        today=local_day_iso()
        existing=db.one('SELECT * FROM study_sessions WHERE plan_id=? AND user_id=? AND day=?',(pid,profile_id,today))
        if existing: return existing
        sid=db.execute('INSERT INTO study_sessions(user_id,plan_id,day,status,started) VALUES(?,?,?,?,?)',(profile_id,pid,today,'active',now()))
        db.execute("INSERT OR REPLACE INTO profile_current_activity(user_id,activity_type,reference_id,subject,topic,status,updated_at) VALUES(?,?,?,?,?,?,?)",(profile_id,'study_session',sid,row['subject'],'','active',now()))
        record_event(db,profile_id,'lesson_started',row['subject'],'',reference_type='study_session',reference_id=sid)
        return db.one('SELECT * FROM study_sessions WHERE id=?',(sid,))

    @router.post('/api/study-sessions/{sid}/event')
    def study_session_event(sid:int,value:StudySessionEvent):
        user(value.profile_id)
        session=db.one('SELECT * FROM study_sessions WHERE id=? AND user_id=?',(sid,value.profile_id))
        if not session: raise HTTPException(404,'No encontramos esa sesión.')
        if session['status'] == 'completed':
            return session
        db.execute('INSERT INTO study_session_events(user_id,session_id,kind,activity_index,note,created) VALUES(?,?,?,?,?,?)',
            (value.profile_id,sid,value.kind,value.activity_index,value.note,now()))
        timestamp=now()
        status=session['status']
        completed=session.get('activities_completed',0); skipped=session.get('activities_skipped',0); difficulties=session.get('difficulties',0); hints=session.get('hints_used',0)
        if value.kind=='completed': completed+=1; status='completed'
        elif value.kind=='skipped': skipped+=1
        elif value.kind=='not_understood': difficulties+=1
        elif value.kind=='hint': hints+=1
        elif value.kind=='paused' and status!='completed': status='paused'
        if status!='completed' and value.kind not in ('completed','paused'): status='active'
        completed_at=timestamp if status=='completed' else session.get('completed')
        db.execute("""UPDATE study_sessions
            SET current_activity_index=?,last_activity_at=?,activities_completed=?,activities_skipped=?,
                difficulties=?,hints_used=?,status=?,completed=?
            WHERE id=?""",
            (value.activity_index,timestamp,completed,skipped,difficulties,hints,status,completed_at,sid))
        plan=db.one("SELECT subject FROM study_plans WHERE id=?",(session['plan_id'],))
        subject=plan['subject'] if plan else ''
        if value.kind=='hint': record_event(db,value.profile_id,'hint_used',subject,'',reference_type='study_session',reference_id=sid)
        elif value.kind=='not_understood': record_event(db,value.profile_id,'explanation_requested',subject,'',reference_type='study_session',reference_id=sid)
        elif value.kind=='completed':
            record_event(db,value.profile_id,'study_session_completed',subject,'',reference_type='study_session',reference_id=sid)
            db.execute("DELETE FROM profile_current_activity WHERE user_id=? AND activity_type='study_session' AND reference_id=?",(value.profile_id,sid))
        elif status!='completed':
            db.execute("INSERT OR REPLACE INTO profile_current_activity(user_id,activity_type,reference_id,subject,topic,status,updated_at) VALUES(?,?,?,?,?,?,?)",(value.profile_id,'study_session',sid,subject,'',status,now()))
        return db.one('SELECT * FROM study_sessions WHERE id=?',(sid,))

    return router
