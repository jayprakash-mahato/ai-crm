import mongoose  from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    name:{
        type:String,
        required:[true,"Name is Required"],
        trim:true,
        maxlength:160,
    },
    email:{
        type:String,
        required:[true,"Email is Required"],
        trim:true,
        unique:true,
        lowercase:true,
        match:[/^\S+@\S+\.\S+$/,"Please Provide a Valid Email"],
        maxlength:254,
    },
    password:{
        type:String,
        required:[true,"Password is Required"],
        minlength:[12,"Password Must Be Atleast 12 Characters"],
        select:false,
    },
    role:{
        type:String,
        enum:["owner","user"],
        default:"owner",
    },
    company:{
        type:String,
        trim:true,
        default:"",
        maxlength:160,
    },
    department: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    designation: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    profileImage: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2048,
    },
    avatar:{
        type:String,
        default:"",
        maxlength:2048,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    
  },
  {
    timestamps:true,
    toJSON:{
        transform(_doc,ret){
            delete ret.password;
            delete ret.__v;
            return ret;
        },
    },
  },
  )

userSchema.pre("validate", function () {
  if (this.role === "owner") {
    this.ownerId = this._id;
  }
});


userSchema.pre("save",async function (){
    if(!this.isModified("password")) return;
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password,salt);
})


userSchema.methods.matchPassword = function (entered){
    return bcrypt.compare(entered,this.password);
}

userSchema.index({ ownerId: 1, role: 1, isActive: 1 });

export const User = mongoose.model("User",userSchema);