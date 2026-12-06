/**
 * This is the Modal to add a new Topic
 */
import { useState, useEffect, use, type Ref } from 'react';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';

// Feedback
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';

// Category name
import TextField from '@mui/material/TextField';

// Button
import Button from '@mui/material/Button';
import { Container, Typography, Box } from '@mui/material';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import { AlertsContext } from '../../components/utils/AlertsManager';
import useAuth from '../../context/useAuth';
import type { ForumTopic } from '../../types';

/** Answer of GET /treasury/topic and GET /fees/topic. */
interface SpecialTopicInfo {
    exists: boolean;
    topic: string | null;
    categoryName: string | null;
}

interface AddTopicProps {
    ref?: Ref<HTMLDivElement>;
    /** Topic to edit; without it a new topic is added to `category`. */
    topicToEdit?: ForumTopic | null;
    category: { id: number; name: string };
    topics?: ForumTopic[];
    /** Closes the dialog. */
    callback: () => void;
    /** Called after an edit was saved. */
    onAddTopic: () => void;
    /** Called with the topic name before the request, to show it right away. */
    onOptimisticAdd?: (topicName: string) => void;
    onAddTopicSuccess?: (topic: ForumTopic) => void;
    onAddTopicFailure?: () => void;
}

interface TopicFormValues {
    Topic: string;
}

const style = {
    position: 'absolute',
    top: '10%',
    left: '50%',
    transform: 'translate(-50%, 0)',
    width: { xs: '90%', sm: 450, md: 500 },
    maxWidth: '95%',
    maxHeight: '85vh',
    overflowY: 'auto',
    bgcolor: 'background.paper',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: 2,
    boxShadow: 24,
    p: { xs: 2.5, sm: 4 },
    boxSizing: 'border-box',
};

const AddTopic = ({ ref, ...props }: AddTopicProps) => {
    const [state, setState] = useState<{ resCode: number | null; resData: string | null }>({ resCode: null, resData: null });
    const alertsManagerRef = use(AlertsContext);
    const { auth } = useAuth();
    // Vorstand and Admin may make a new topic the Teamkasse or the Mitgliedsbeiträge topic,
    // while there is none of that kind.
    const canCreateTreasury = !props.topicToEdit && (auth.roles === 'Vorstand' || auth.roles === 'Admin');
    const [treasuryTopic, setTreasuryTopic] = useState<SpecialTopicInfo | null>(null);
    const [feesTopic, setFeesTopic] = useState<SpecialTopicInfo | null>(null);
    const [special, setSpecial] = useState<'' | 'TREASURY' | 'FEES'>('');
    // Set when GET /treasury/topic or /fees/topic failed: the special-topic options are then missing.
    const [specialLoadFailed, setSpecialLoadFailed] = useState(false);

    useEffect(() => {
        if (!canCreateTreasury) return;
        api.get<SpecialTopicInfo>('/treasury/topic')
            .then((res) => setTreasuryTopic(res.data))
            .catch(() => { setTreasuryTopic(null); setSpecialLoadFailed(true); });
        api.get<SpecialTopicInfo>('/fees/topic')
            .then((res) => setFeesTopic(res.data))
            .catch(() => { setFeesTopic(null); setSpecialLoadFailed(true); });
    }, [canCreateTreasury]);

    const chooseSpecial = (kind: 'TREASURY' | 'FEES', checked: boolean, defaultName: string) => {
        setSpecial(checked ? kind : '');
        if (checked && !topicName.trim()) {
            setValue('Topic', defaultName, { shouldValidate: true });
        }
    };

    const validationSchema = yup.object({
        Topic: yup.string().required("Name des Themas ist erforderlich").min(3, "Name muss min. 3 Zeichen haben").max(35, "Name darf max. 35 Zeichen haben"),
    });

    const { register, handleSubmit: handleFormSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<TopicFormValues>({
        resolver: yupResolver(validationSchema),
        defaultValues: {
            Topic: props.topicToEdit ? props.topicToEdit.topic : '',
        }
    });
    const topicName = watch("Topic") || "";

    // Reset form values if topicToEdit changes
    useEffect(() => {
        reset({
            Topic: props.topicToEdit ? props.topicToEdit.topic : '',
        });
    }, [props.topicToEdit, reset]);

    async function saveTopicToDB(vals: TopicFormValues) {
        const isEdit = !!props.topicToEdit;
        const url = '/forum/topic';
        const data = isEdit ? {
            id: props.topicToEdit!.id,
            topic: vals.Topic
        } : {
            topic: vals.Topic,
            ...(special ? { specialType: special } : {}),
        };
        const method = isEdit ? 'post' : 'put';
        const params = isEdit ? {} : { category: props.category.id };

        try {
            const response = await api<ForumTopic>({
                method,
                url,
                data,
                params
            });

            setState({ resCode: response.status, resData: "" });
            alertsManagerRef.current?.showAlert('success', isEdit ? 'Thema erfolgreich aktualisiert' : 'Thema: ' + vals.Topic + ' Erfolgreich erstellt');

            props.callback();
            if (isEdit) {
                props.onAddTopic();
            } else if (props.onAddTopicSuccess) {
                props.onAddTopicSuccess(response.data);
            }
            reset({ Topic: '' });
        } catch (error) {
            const resCode = getErrorStatus(error) ?? 500;
            let resData: string;

            if (resCode === 401) {
                resData = "Nicht angemeldet!";
            } else if (resCode === 403 || resCode === 406) {
                resData = extractErrorMessage(error) || "Du bist für diese Aktion nicht berechtigt!";
            } else if (resCode === 429) {
                resData = "Zu viele Anfragen — bitte warte einen Moment.";
                alertsManagerRef.current?.showAlert('warning', resData);
            } else {
                resData = extractErrorMessage(error) || "Ein Fehler ist aufgetreten.";
            }

            setState({ resCode, resData });
            if (!isEdit && props.onAddTopicFailure) {
                props.onAddTopicFailure();
            }
        }
    }

    const onSubmit = async (data: TopicFormValues) => {
        if (!props.topicToEdit && props.onOptimisticAdd) {
            props.onOptimisticAdd(data.Topic);
        }
        await saveTopicToDB(data);
    };

    const { resCode, resData } = state;

    return (
        <div ref={ref} tabIndex={-1}>
            <Container className="Form-Container" sx={style}>
                <Typography sx={{ marginBottom: 5 }}>
                    {props.topicToEdit ? 'Thema editieren' : `Neues Thema zu ${props.category.name} hinzufügen`}
                </Typography>
                <form onSubmit={handleFormSubmit(onSubmit)} className="Form">
                    <TextField
                        variant="outlined"
                        label="Name des Themas"
                        error={!!errors.Topic}
                        helperText={errors.Topic ? `${errors.Topic.message} (${topicName.length}/35)` : `${topicName.length}/35`}
                        // setValue() fills the name for a special topic; the label must move out of the way.
                        slotProps={{ htmlInput: { maxLength: 35 }, inputLabel: { shrink: topicName.length > 0 ? true : undefined } }}
                        {...register("Topic")}
                        sx={{ mb: 3, width: '100%' }}
                    />
                    {canCreateTreasury && treasuryTopic && !treasuryTopic.exists && (
                        <Box sx={{ mb: 3 }}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={special === 'TREASURY'}
                                        onChange={(e) => chooseSpecial('TREASURY', e.target.checked, 'Teamkasse')}
                                    />
                                }
                                label="Als Teamkasse-Thema anlegen"
                            />
                            <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
                                Das Thema zeigt die Teamkasse (Bankkonto und PayPal) und hat keine Beiträge.
                                Es kann nur ein Teamkasse-Thema geben.
                            </Typography>
                        </Box>
                    )}
                    {canCreateTreasury && feesTopic && !feesTopic.exists && (
                        <Box sx={{ mb: 3 }}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={special === 'FEES'}
                                        onChange={(e) => chooseSpecial('FEES', e.target.checked, 'Mitgliedsbeiträge')}
                                    />
                                }
                                label="Als Mitgliedsbeiträge-Thema anlegen"
                            />
                            <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
                                Jedes Jahr bekommt hier einen Beitrag mit der Liste aller Mitglieder. Mitglieder melden ihre
                                Zahlung, Vorstand oder Admin bestätigen sie; sie wird dann in der Teamkasse gebucht.
                            </Typography>
                        </Box>
                    )}
                    {canCreateTreasury && treasuryTopic?.exists && (
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                            Die Teamkasse ist schon im Thema „{treasuryTopic.topic}“ ({treasuryTopic.categoryName}).
                            Um sie hier anzulegen, lösche zuerst das bestehende Thema. Die Buchungen bleiben erhalten.
                        </Typography>
                    )}
                    {canCreateTreasury && feesTopic?.exists && (
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                            Das Mitgliedsbeiträge-Thema ist schon „{feesTopic.topic}“ ({feesTopic.categoryName}).
                            Um es hier anzulegen, lösche zuerst das bestehende Thema. Beitragsjahre und Zahlungen bleiben erhalten.
                        </Typography>
                    )}
                    {canCreateTreasury && specialLoadFailed && (
                        <Alert severity="warning" sx={{ mb: 3 }}>
                            Teamkasse und Mitgliedsbeiträge konnten nicht geladen werden. Das Thema wird als normales Thema angelegt.
                        </Alert>
                    )}
                    <Grid container sx={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Button onClick={props.callback} color="error"> Abbrechen </Button>
                        <Button disabled={isSubmitting} type="submit">
                            {props.topicToEdit ? 'Speichern' : 'Hinzufügen'}
                        </Button>
                    </Grid>
                </form>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', mt: 2 }}>
                    <Stack spacing={2}>
                        {!!resData && resCode !== null && resCode > 200 ? (
                            <Alert severity="error" style={{ whiteSpace: "pre-wrap" }}>{resData}</Alert>
                        ) : null}
                    </Stack>
                </Box>
            </Container>
        </div>
    );
};

export default AddTopic;
