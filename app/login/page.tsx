import FirebaseLogin from '../firebase-login';

export default async function LoginPage({searchParams}:{searchParams:Promise<{request?:string}>}){
 const {request}=await searchParams;
 return <FirebaseLogin initialRegister={request==='1'}/>;
}
