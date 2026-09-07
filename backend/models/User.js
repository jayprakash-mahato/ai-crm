import mongoose  from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
    {
    name:{
        type:String,
        required:[true,"Name is Required"],
        trim:true,
    },
    email:{
        type:String,
        required:[true,"Email is Required"],
        trim:true,
        unique:true,
        lowercase:true,
        match:[/^\S+@\S+\.\S+$/,"Please Provide a Valid Email"],
    },
    password:{
        type:String,
        required:[true,"Password is Required"],
        trim:true,
        minlength:[6,"Password Must Be Atleast 6 Character"],
        Select:false,
    },
    role:{
        type:String,
        enum:["owner","member"],
        default:"owner",
    },
    company:{
        type:String,
        trim:true,
        default:""
    },
    avatar:{
        type:String,
        default:""
    },
    
},
{timestamps:true}

)


userSchema.pre("save",async function (next){
    if(!this.isModified("password")) return next();
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password,salt);
    next();
})


userSchema.methods.matchPassword = function (entered){
    return bcrypt.compare(entered,this.password);
}

export const User = mongoose.model("User",userSchema);