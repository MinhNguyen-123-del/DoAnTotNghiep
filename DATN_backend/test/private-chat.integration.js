require("dotenv").config({quiet:true});
const mongoose=require("mongoose"),jwt=require("jsonwebtoken"),assert=require("node:assert/strict"),http=require("node:http"),{randomUUID}=require("node:crypto");
const {io:client}=require("../../DATN_Frontend/node_modules/socket.io-client");
async function main(){
 const dbName=`codex_chat_${randomUUID().replaceAll("-","")}`;await mongoose.connect(process.env.MONGODB_URI,{dbName,serverSelectionTimeoutMS:5000});
 const app=require("../src/app"),attach=require("../src/modules/students/private-chat.socket"),User=require("../src/modules/users/user.model"),Faculty=require("../src/modules/curriculums/faculty.model"),Major=require("../src/modules/curriculums/major.model"),Class=require("../src/modules/administrative-class/administrative-class.model"),Student=require("../src/modules/students/student-profile.model");
 const server=http.createServer(app),io=attach(server),sockets=[];
 try{
  const faculty=await Faculty.create({facultyCode:"CHAT",name:"Test"}),major=await Major.create({majorCode:"CHAT",name:"Test",faculty:faculty._id});
  const advisor=await User.create({email:"advisor@chat.test",password:"test-password-123",role:"advisor",faculty:faculty._id,staffVerified:true}),studentUser=await User.create({email:"student@chat.test",password:"test-password-123",role:"student"}),other=await User.create({email:"other@chat.test",password:"test-password-123",role:"student"});
  const cls=await Class.create({classCode:"CHAT",className:"Chat",major:major._id,cohort:"K26",homeroomTeacher:advisor._id});
  const student=await Student.create({user:studentUser._id,studentCode:"CHAT1",fullName:"Chat",cohort:"K26",admissionYear:2026,administrativeClass:cls._id,faculty:{code:"CHAT"},major:{code:"CHAT"}});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const url=`http://127.0.0.1:${server.address().port}`;
  const token=u=>jwt.sign({userId:String(u._id),role:u.role,authVersion:0},process.env.JWT_ACCESS_SECRET,{algorithm:"HS256",expiresIn:"5m"});
  async function connect(u){const s=client(url,{auth:{token:token(u)},forceNew:true});sockets.push(s);await new Promise((resolve,reject)=>{s.once("connect",resolve);s.once("connect_error",reject);});return s;}
  const a=await connect(advisor),b=await connect(studentUser),c=await connect(other);const payload={studentId:String(student._id)};
  const ack=(s,event,data)=>new Promise(resolve=>s.timeout(3000).emit(event,data,(err,result)=>resolve(err?{ok:false,error:String(err)}:result)));
  assert.equal((await ack(c,"join-private",payload)).ok,false);assert.equal((await ack(a,"join-private",payload)).ok,true);assert.equal((await ack(b,"join-private",payload)).online,true);
  const received=new Promise(resolve=>a.once("private-message",resolve));const sent=await ack(b,"private-message",{...payload,content:"ephemeral-chat-test"});assert.equal(sent.online,true);assert.equal((await received).content,"ephemeral-chat-test");
  await User.updateOne({_id:advisor._id},{$set:{status:"locked"}});assert.equal((await ack(b,"private-message",{...payload,content:"blocked"})).ok,false);
  for(const collection of await mongoose.connection.db.listCollections().toArray()){const docs=await mongoose.connection.db.collection(collection.name).find({}).toArray();assert.equal(JSON.stringify(docs).includes("ephemeral-chat-test"),false);}
  console.log("PASS: real-time delivery, authorization, account lock and no message persistence");
 }finally{for(const s of sockets)s.disconnect();await new Promise(resolve=>io.close(resolve));if(mongoose.connection.name===dbName&&/^codex_chat_[a-f0-9]{32}$/.test(dbName))await mongoose.connection.dropDatabase();await mongoose.disconnect();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
