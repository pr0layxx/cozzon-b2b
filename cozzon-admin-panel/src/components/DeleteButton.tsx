import { Trash2 } from "lucide-react";
import { useDialogs } from "./dialogs";

interface DeleteProps {
  type:string;
  name:string;
  path:string;
  message:string;
}

// Keep the confirmation and server errors in the same modal as other admin actions.
export function DeleteButton({type,name,path,message}:DeleteProps){
  const dialogs=useDialogs();
  const title="Delete "+type;
  return <button type="button" className="button secondary small deleteRecord"
    title={title} aria-label={title+" "+name}
    onClick={event=>{
      event.stopPropagation();
      dialogs.form({title,subtitle:name,description:message,
        fields:[],method:"DELETE",path,danger:true,buttonLabel:title});
    }}>
    <Trash2 size={15} aria-hidden="true"/> Delete
  </button>;
}

const labels:Record<string,string>={
  GALLERY:"gallery item",PORTFOLIO:"client",TESTIMONIAL:"testimonial",CMS:"page"
};

export function DeleteContent({kind,title,id}:{kind:string;title:string;id:string}){
  return <DeleteButton type={labels[kind]??"content"} name={title}
    path={"/admin/content/"+id}
    message="This permanently removes the entry, including any published version and scheduled publication. Its files stay in the media library."/>;
}
