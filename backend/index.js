import "dotenv/config";
import express from "express";
import cors from "cors";
 import morgan from "morgan";

 import { connectDB } from "./config/db.js";
 import { notFound,errorHndler } from "./middleware/error.middleware.js";

 const app = express();

//  moddlewares

 app.use(cors(
    {
        origin:process.env.CLIENT_URL || "http://localhost:5173",
        credentials:true,
    }
 ))

 app.use(express.json({limit:"1mb"}));
 app.use(express.urlencoded({extended:true}));

 if(process.env.NODE_ENV !== "production") 
    app.use(morgan("dev"));


//  Routes

app.get("/api/health",(req,res)=>res.json({success:true,status:"ok",service:"TTP CRM API"}));

app.use(notFound);
app.use(errorHndler);


const PORT =  process.env.PORT || 8000;

const start = async ()=>{
    try{
        await connectDB();
        app.listen(PORT,()=>console.log(`server is Running on Port ${PORT}`));

    }catch(err){
        console.error("fail to start server",err.message );
        process.exit(1);

    }
}
start();

export default app;

