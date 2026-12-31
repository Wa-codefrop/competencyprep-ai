// One local job per process. All input comes from a bounded, read-only memory
// buffer after network, file, process and thread creation have been denied.
#include <errno.h>
#include <stdint.h>
#include <string.h>
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/avutil.h>
#include <libswresample/swresample.h>

#define VIDEO_SECONDS 60
#define MAX_PIXELS (1280 * 720)
#define AUDIO_SAMPLES (48000 * 60)
#define MAX_FRAMES 1800
#define CHECK(condition) do { if (!(condition)) return 0; } while (0)

typedef struct {
    const uint8_t *bytes;
    int length, cursor;
} Input;

static int pull(void *opaque, uint8_t *buffer, int size) {
    Input *input = opaque;
    int n = FFMIN(input->length - input->cursor, size);
    if (n <= 0) return AVERROR_EOF;
    memcpy(buffer, input->bytes + input->cursor, n);
    input->cursor += n;
    return n;
}

static int64_t seek_input(void *opaque, int64_t offset, int whence) {
    Input *input = opaque;
    whence &= ~AVSEEK_FORCE;
    if (whence == AVSEEK_SIZE) return input->length;
    if (offset < -input->length || offset > input->length) return AVERROR(EINVAL);
    if (whence == SEEK_CUR) offset += input->cursor;
    else if (whence == SEEK_END) offset += input->length;
    else if (whence != SEEK_SET) return AVERROR(EINVAL);
    if (offset < 0 || offset > input->length) return AVERROR(EINVAL);
    input->cursor = (int)offset;
    return offset;
}

static int deny_external(AVFormatContext *ctx, AVIOContext **io, const char *url,
                         int flags, AVDictionary **opts) {
    (void)ctx; (void)io; (void)url; (void)flags; (void)opts;
    return AVERROR(EPERM);
}

typedef struct {
    AVCodecContext *decoder;
    AVStream *stream;
    int frames, packets, samples, rate, channels;
    int64_t pixels, end;
    int16_t *speech;
    int written, sample_format;
    SwrContext *converter;
} Track;

// Produce at most fifteen seconds of mono speech. Require a continuous
// timeline from zero so speech offsets also address the original clip.
#define SPEECH_SAMPLES (15 * 16000)
static int speech_frame(Track *t, AVFrame *frame) {
    CHECK(frame->pts != AV_NOPTS_VALUE && t->samples <= 15 * t->rate);
    const int64_t actual = av_rescale_q(frame->pts, t->stream->time_base, (AVRational){1, t->rate});
    const int expected = t->samples - frame->nb_samples;
    CHECK(actual >= expected - t->rate / 50 && actual <= expected + t->rate / 50);
    if (!t->converter) {
        t->sample_format = frame->format;
        AVChannelLayout mono = AV_CHANNEL_LAYOUT_MONO;
        CHECK(swr_alloc_set_opts2(&t->converter, &mono, AV_SAMPLE_FMT_S16, 16000,
                                  &frame->ch_layout, frame->format, t->rate, 0, NULL) == 0);
        CHECK(swr_init(t->converter) == 0);
    }
    CHECK(frame->format == t->sample_format && t->written < SPEECH_SAMPLES);
    uint8_t *out = (uint8_t *)(t->speech + t->written);
    int n = swr_convert(t->converter, &out, SPEECH_SAMPLES - t->written,
                        (const uint8_t *const *)frame->extended_data, frame->nb_samples);
    CHECK(n >= 0 && n <= SPEECH_SAMPLES - t->written);
    t->written += n;
    return 1;
}

static int decode(Track *t, AVPacket *packet, AVFrame *frame) {
    CHECK(avcodec_send_packet(t->decoder, packet) == 0);
    for (;;) {
        int ret = avcodec_receive_frame(t->decoder, frame);
        if (ret == AVERROR(EAGAIN)) return packet != NULL;
        if (ret == AVERROR_EOF) return packet == NULL;
        CHECK(ret == 0 && !frame->decode_error_flags && !(frame->flags & AV_FRAME_FLAG_CORRUPT));
        const AVCodecParameters *p = t->stream->codecpar;
        t->frames++;
        if (p->codec_type == AVMEDIA_TYPE_VIDEO) {
            CHECK(frame->width == p->width && frame->height == p->height);
            CHECK(t->frames <= MAX_FRAMES);
            t->pixels += (int64_t)frame->width * frame->height;
            CHECK(t->pixels <= 200000000);
        } else {
            CHECK(frame->sample_rate == t->rate && frame->ch_layout.nb_channels == t->channels);
            CHECK(frame->nb_samples > 0 && frame->nb_samples <= AUDIO_SAMPLES - t->samples);
            t->samples += frame->nb_samples;
            CHECK(t->samples <= 60 * t->rate);
            if (t->speech) CHECK(speech_frame(t, frame));
            if (p->codec_id == AV_CODEC_ID_AAC) CHECK(t->decoder->profile == AV_PROFILE_AAC_LOW);
        }
        av_frame_unref(frame);
    }
}

// The supervisor resolves all native symbols before the syscall filter and
// starts a separate short-lived process for each input. No decoder is reused.
int media_ready(void) {
    av_log_set_level(AV_LOG_QUIET);
    av_max_alloc(32 * 1024 * 1024);
    return swresample_version() == AV_VERSION_INT(6, 1, 100) &&
           avformat_version() == AV_VERSION_INT(62, 3, 100) &&
           avcodec_version() == AV_VERSION_INT(62, 11, 100) &&
           avutil_version() == AV_VERSION_INT(60, 8, 100);
}

static int process_media(const uint8_t *data, int length, int kind, int16_t *speech) {
    CHECK(length > 0 && length <= (2 << 20) && kind >= (speech ? 8 : 10) && kind <= 12);
    const int webm = kind == 12, audio_only = kind <= 10;
    Input input = {data, length, 0};
    const AVInputFormat *demux = av_find_input_format(kind == 8 ? "wav" : kind == 9 ? "mp3" : webm ? "matroska" : "mov");
    AVFormatContext *fmt = avformat_alloc_context();
    uint8_t *buffer = av_malloc(32768);
    CHECK(fmt && buffer && demux);
    fmt->pb = avio_alloc_context(buffer, 32768, 0, &input, pull, NULL, seek_input);
    CHECK(fmt->pb);
    fmt->io_open = deny_external;
    fmt->max_streams = audio_only ? 1 : 2;
    fmt->flags |= AVFMT_FLAG_CUSTOM_IO;
    fmt->error_recognition = AV_EF_EXPLODE;
    CHECK(avformat_open_input(&fmt, NULL, demux, NULL) == 0);
    CHECK(fmt->nb_streams > 0 && fmt->nb_streams <= 2 && !fmt->nb_chapters && !fmt->nb_programs);
    CHECK(fmt->duration == AV_NOPTS_VALUE || (fmt->duration > 0 && fmt->duration <= 60 * AV_TIME_BASE));
    if (kind == 9) {
        CHECK(fmt->nb_streams == 1 && fmt->streams[0]->codecpar->codec_id == AV_CODEC_ID_MP3);
        CHECK(avformat_find_stream_info(fmt, NULL) == 0 && fmt->nb_streams == 1);
    }
    Track tracks[2] = {0};
    int audio = 0, video = 0;
    for (unsigned i = 0; i < fmt->nb_streams; i++) {
        Track *t = tracks + i;
        t->stream = fmt->streams[i];
        const AVCodecParameters *p = t->stream->codecpar;
        CHECK(!(t->stream->disposition & AV_DISPOSITION_ATTACHED_PIC));
        CHECK(p->extradata_size >= 0 && p->extradata_size <= 8192);
        CHECK(t->stream->time_base.num > 0 && t->stream->time_base.den > 0);
        if (p->codec_type == AVMEDIA_TYPE_VIDEO) {
            CHECK(++video == 1 && !audio_only);
            CHECK(webm ? (p->codec_id == AV_CODEC_ID_VP8 || p->codec_id == AV_CODEC_ID_VP9)
                       : p->codec_id == AV_CODEC_ID_H264);
            CHECK(p->width > 0 && p->width <= 1280 && p->height > 0 && p->height <= 720);
        } else {
            CHECK(p->codec_type == AVMEDIA_TYPE_AUDIO && ++audio == 1);
            CHECK(p->codec_id == (kind == 8 ? AV_CODEC_ID_PCM_S16LE : kind == 9 ? AV_CODEC_ID_MP3
                                   : webm ? AV_CODEC_ID_OPUS : AV_CODEC_ID_AAC));
            t->speech = speech;
            t->channels = p->ch_layout.nb_channels;
            t->rate = p->sample_rate;
            CHECK(t->channels >= 1 && t->channels <= 2 && t->rate >= 8000 && t->rate <= 48000);
        }
        const AVCodec *codec = avcodec_find_decoder(p->codec_id);
        CHECK(codec);
        t->decoder = avcodec_alloc_context3(codec);
        CHECK(t->decoder && avcodec_parameters_to_context(t->decoder, p) == 0);
        t->decoder->max_pixels = MAX_PIXELS;
        t->decoder->thread_count = 1;
        t->decoder->thread_type = 0;
        t->decoder->err_recognition = AV_EF_EXPLODE | AV_EF_BITSTREAM | AV_EF_BUFFER;
        CHECK(avcodec_open2(t->decoder, codec, NULL) == 0);
    }
    CHECK(audio_only ? audio == 1 : video == 1);
    CHECK(!speech || audio == 1);
    int samples = 0;
    AVPacket *pkt = av_packet_alloc();
    AVFrame *frame = av_frame_alloc();
    CHECK(pkt && frame);
    int status, count = 0;
    int64_t total_bytes = 0;
    while ((status = av_read_frame(fmt, pkt)) == 0) {
        CHECK(++count <= 6000 && (unsigned)pkt->stream_index < fmt->nb_streams);
        CHECK(pkt->size > 0 && !(pkt->flags & AV_PKT_FLAG_CORRUPT));
        CHECK((total_bytes += pkt->size) <= length);
        Track *t = tracks + pkt->stream_index;
        t->packets++;
        CHECK(pkt->pts != AV_NOPTS_VALUE && pkt->duration >= 0);
        AVRational unit = t->stream->time_base;
        if (speech) {
            CHECK(av_compare_ts(pkt->pts, unit, -20, (AVRational){1, 1000}) >= 0);
        }
        CHECK(av_compare_ts(pkt->pts, unit, -1, (AVRational){1, 1}) >= 0);
        CHECK(pkt->pts <= INT64_MAX - pkt->duration);
        int64_t end = pkt->pts + pkt->duration;
        CHECK(av_compare_ts(end, unit, VIDEO_SECONDS, (AVRational){1, 1}) <= 0);
        t->end = FFMAX(end, t->end);
        CHECK(decode(t, pkt, frame));
        av_packet_unref(pkt);
    }
    CHECK(status == AVERROR_EOF && !fmt->pb->error);
    for (unsigned i = 0; i < fmt->nb_streams; i++) {
        Track *t = tracks + i;
        CHECK(t->packets && decode(t, NULL, frame) && t->frames && t->end > 0);
        CHECK(!t->stream->nb_frames || t->stream->nb_frames == t->packets);
        if (t->speech) {
            CHECK(t->converter);
            uint8_t *out = (uint8_t *)(speech + t->written);
            int n = swr_convert(t->converter, &out, SPEECH_SAMPLES - t->written, NULL, 0);
            CHECK(n >= 0 && n <= SPEECH_SAMPLES - t->written);
            samples = t->written + n;
        }
    }
    return speech ? samples : 1;
}

int inspect_media(const uint8_t *data, int length, int kind) {
    return process_media(data, length, kind, NULL);
}

int speech_samples(const uint8_t *data, int length, int kind, int16_t *out, int capacity) {
    CHECK(out && capacity == SPEECH_SAMPLES);
    return process_media(data, length, kind, out);
}
