import { DeleteButton } from "../components/DeleteButton";
import { UploadMedia } from "../components/UploadMedia";
import { Eye, EyeOff, Pencil, Upload } from "lucide-react";
import { api, text, number, date, type RecordData } from "../api";
import { useDialogs } from "../components/dialogs";
import { field } from "../components/forms";
import { PageHeading, ResourceList, Details, Badge, MediaPreview, col } from "../components/ui";
import { fileSize, MediaThumb, previewTitle } from "../components/MediaThumb";

export function MediaPage(){
  const dialogs=useDialogs();
  function preview(row:RecordData){
    dialogs.open(previewTitle(row),<>
      <div className="libraryPreview"><MediaPreview id={text(row.id)} mime={text(row.mime)}/></div>
      <Details items={[
        {label:"Original filename",value:text(row.originalFilename)||"Unavailable"},
        {label:"Display name",value:text(row.displayName)||"Default"},
        {label:"Stored format",value:text(row.mime)},
        {label:"Size",value:fileSize(number(row.bytes))},
        {label:"Uploaded",value:date(row.createdAt,true)},
        {label:"Media ID",value:text(row.id)}
      ]}/>
    </>,{wide:true});
  }
  function rename(row:RecordData){
    dialogs.form({
      title:"Rename media",subtitle:previewTitle(row),
      description:"Leave blank to restore the original or stored filename. Links stay the same.",
      fields:[field("displayName","Display name",{full:true})],
      initial:{displayName:row.displayName||""},buttonLabel:"Save name",
      submit:body=>api.mutate("PATCH","/admin/media/"+text(row.id),{displayName:text(body.displayName).trim()||null})
    });
  }
  function visibility(row:RecordData){
    const action=row.public?"Unpublish":"Publish";
    dialogs.form({
      title:action+" media",subtitle:previewTitle(row),
      description:row.public?"This file will become private. Existing public links may stop working.":"Anyone with the link can access public media. Keep proofs and private artwork private.",
      fields:[],buttonLabel:action,
      submit:()=>api.mutate("PATCH","/admin/media/"+text(row.id),{public:!row.public})
    });
  }
  return <div className="mediaLibrary">
    <PageHeading title="Media library" description="Manage photos, videos and private artwork."
      actions={<button className="button primary" onClick={()=>dialogs.open("Upload media",<UploadMedia/>,{wide:true})}>
        <Upload size={18}/> Upload media</button>}/>
    <ResourceList path="/admin/media" title="Files" search="Search name or extension" columns={[
      col("File","filename",row=><div className="mediaIdentity">
        <MediaThumb item={row}/>
        <div><strong>{previewTitle(row)}</strong>
          {!!row.displayName&&!!row.originalFilename&&<small>{text(row.originalFilename)}</small>}
          <small>{text(row.mime)} · {fileSize(number(row.bytes))} · {date(row.createdAt,true)}</small>
        </div>
      </div>),
      col("Visibility","public",row=><Badge value={row.public?"PUBLIC":"PRIVATE"}/>)
    ]} actions={row=><div className="libraryActions">
      <button type="button" className="button secondary small" onClick={()=>preview(row)}><Eye size={15}/>Preview</button>
      <button type="button" className="button secondary small" onClick={()=>rename(row)}><Pencil size={15}/>Rename</button>
      <button type="button" className="button secondary small" onClick={()=>visibility(row)}>
        {row.public?<EyeOff size={15}/>:<Eye size={15}/>} {row.public?"Unpublish":"Publish"}
      </button>
      <DeleteButton type="media" name={previewTitle(row)}
        path={"/media/"+text(row.id)+(row.public?"?unpublish=true":"")}
        message={(row.public?"This will unpublish and delete this file. Existing direct links will stop working. ":"This will delete this file. ")+"Files linked to products, website content, artwork or settings are protected."}/>
    </div>}/>
  </div>;
}
